/*
 * What the Transcribe editor draws on top of the plain text, and nothing it
 * changes: headers stay ordinary text you type into, with their brackets muted
 * and their singers coloured; `<i>` and `<b>` show their effect while the tags
 * stay in the text, dimmed; a line gets a thin tint of the singer who has it.
 * Everything here is a mark or a line class, so the text, the cursor and the
 * layout behave as they do without it.
 */
import type { Extension, Range } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	EditorView,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { plainHeaders } from "$/components/LyricMarkupEditor/plain-headers";
import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import {
	type HeaderLegend,
	type NameKind,
	parseHeader,
	singerName,
} from "./singers";
import { isTitleHeader } from "./title-header";
import type { Singer } from "./transcript-store";
import { BOLD, ITALIC, readVoices } from "./voice-tags";

/** How many colours singers cycle through; each is a Radix hue in the CSS. */
export const HUES = 6;

export type MarkKind =
	| "bracket"
	| "type"
	| "tag"
	| "italic"
	| "bold"
	| "boldItalic"
	| "name"
	| "notReadable";

export interface MarkSpan {
	/** Offsets in the line. */
	from: number;
	to: number;
	kind: MarkKind;
	/** The singer a name belongs to, as an index into the list; -1 for none. */
	singer?: number;
}

/** Where each character of the voice-free text sits in the source. */
function sourceOf(source: string): number[] {
	const { at } = readVoices(source);
	const out: number[] = [];
	for (let index = 0; index < source.length; index++)
		if (at[index + 1] === at[index] + 1) out[at[index]] = index;
	return out;
}

const STYLE_KIND: Record<number, MarkKind> = {
	[ITALIC]: "italic",
	[BOLD]: "bold",
	[ITALIC | BOLD]: "boldItalic",
};

/** The tags, and the text they style. */
function voiceSpans(line: string): MarkSpan[] {
	const spans: MarkSpan[] = [];
	for (const tag of line.matchAll(/<\/?[ib]>/gi))
		spans.push({
			from: tag.index,
			to: tag.index + tag[0].length,
			kind: "tag",
		});
	const { marks } = readVoices(line);
	const source = sourceOf(line);
	let start = -1;
	const close = (end: number) => {
		if (start < 0) return;
		const kind = STYLE_KIND[marks[start]];
		const from = source[start];
		const to = source[end - 1] + 1;
		if (kind && to > from) spans.push({ from, to, kind });
		start = -1;
	};
	for (let index = 0; index < marks.length; index++) {
		const joined =
			start >= 0 &&
			marks[index] === marks[start] &&
			source[index] === source[index - 1] + 1;
		if (!joined) close(index);
		if (start < 0 && marks[index]) start = index;
	}
	close(marks.length);
	return spans;
}

/** The marks a header line gets, on top of the voice marks. */
function headerSpans(
	line: string,
	legend: HeaderLegend | null,
	singerOf: (name: string) => number,
): MarkSpan[] {
	const lead = line.length - line.trimStart().length;
	const header = line.trim();
	const spans: MarkSpan[] = [
		{ from: lead, to: lead + 1, kind: "bracket" },
		{
			from: lead + header.length - 1,
			to: lead + header.length,
			kind: "bracket",
		},
	];
	const { plain } = readVoices(header);
	const source = sourceOf(header);
	const colon = plain.search(/[:：]/);
	const typeEnd = colon < 0 ? plain.length - 1 : colon;
	if (typeEnd > 1)
		spans.push({
			from: lead + source[1],
			to: lead + source[typeEnd - 1] + 1,
			kind: "type",
		});
	if (colon < 0 || !legend) return spans;
	if (!legend.valid) {
		spans.push({
			from: lead + source[colon] + 1,
			to: lead + header.length - 1,
			kind: "notReadable",
		});
		return spans;
	}
	for (const voice of legend.voices)
		for (const span of voice.spans)
			spans.push({
				from: lead + source[span.start],
				to: lead + source[span.end - 1] + 1,
				kind: "name",
				singer: singerOf(span.name),
			});
	return spans;
}

/**
 * The marks of one line, as offsets in it. A header passes its legend, read
 * with the names the list knows.
 */
export function markLine(
	line: string,
	legend?: HeaderLegend | null,
	singerOf: (name: string) => number = () => -1,
): MarkSpan[] {
	const spans = voiceSpans(line);
	if (legend !== undefined && getSectionHeader(line))
		spans.push(...headerSpans(line, legend, singerOf));
	return spans.sort((a, b) => a.from - b.from || b.to - a.to);
}

export interface MarkClasses {
	bracket: string;
	type: string;
	tag: string;
	italic: string;
	bold: string;
	boldItalic: string;
	name: string;
	notReadable: string;
	/** The line a singer has, and the one sung together. */
	line: string;
	unison: string;
	/** One per colour, `HUES` of them. */
	hues: readonly string[];
}

/**
 * The looks a line is written in, in order, judged by its letters and digits:
 * a comma or a bracket left outside the tags doesn't make it another look.
 */
export function looksOf(line: string): number[] {
	const { plain, marks } = readVoices(line);
	const looks: number[] = [];
	for (const only of [/[\p{L}\p{N}]/u, /\S/]) {
		for (let index = 0; index < plain.length; index++)
			if (only.test(plain[index]) && !looks.includes(marks[index]))
				looks.push(marks[index]);
		if (looks.length) break;
	}
	return looks;
}

export interface LineSingers {
	/** Who sings the line; every look's names, one after the other, when mixed. */
	names: string[];
	/** Whether the line is written in more than one look. */
	mixed: boolean;
}

/**
 * Who sings a line, by the header above it. A line in one look belongs to that
 * look's singer or group. A line in several (`<i>one</i> two`) has no single
 * singer, so it is left uncoloured and names everyone it uses.
 */
export function lineSingers(
	legend: HeaderLegend | null | undefined,
	line: string,
): LineSingers | undefined {
	if (!legend?.valid || !line.trim() || getSectionHeader(line)) return;
	const names = looksOf(line).flatMap(
		(look) => legend.voices.find(({ style }) => style === look)?.names ?? [],
	);
	if (!names.length) return;
	return { names, mixed: looksOf(line).length > 1 };
}

/** The colour of the singer at a place in the list. */
export const hueOf = (index: number) => index % HUES;

export interface TranscriptMarksOptions {
	singers: readonly Singer[];
	/** Which of a singer's names this text uses. */
	kind: NameKind;
	classes: MarkClasses;
	/** What a header whose singers can't be read says when hovered. */
	notReadable: string;
}

export function transcriptMarks({
	singers,
	kind,
	classes,
	notReadable,
}: TranscriptMarksOptions): Extension {
	const known = singers.flatMap((s) => [s.name, s.roman]).filter(Boolean);
	const singerOf = (name: string) =>
		singers.findIndex(
			(s) =>
				singerName(s, kind) === name || s.name === name || s.roman === name,
		);
	const markClass: Record<MarkKind, string> = {
		bracket: classes.bracket,
		type: classes.type,
		tag: classes.tag,
		italic: classes.italic,
		bold: classes.bold,
		boldItalic: classes.boldItalic,
		name: classes.name,
		notReadable: classes.notReadable,
	};

	const build = (view: EditorView) => {
		const { doc } = view.state;
		// Tags show where the cursor is, or the selection reaches, so they can be
		// edited; anywhere else the text is just styled.
		const touched = new Set<number>();
		for (const range of view.state.selection.ranges) {
			const from = doc.lineAt(range.from).number;
			const to = doc.lineAt(range.to).number;
			for (let number = from; number <= to; number++) touched.add(number);
		}
		const hidden: Range<Decoration>[] = [];
		const last = view.visibleRanges.reduce(
			(end, range) => Math.max(end, doc.lineAt(range.to).number),
			0,
		);
		const first = view.visibleRanges.reduce(
			(start, range) => Math.min(start, doc.lineAt(range.from).number),
			doc.lines,
		);
		const out: Range<Decoration>[] = [];
		// The section a line is in is told by the header above it, which may be
		// above what is on screen.
		let legend: HeaderLegend | null | undefined;
		const cache = new Map<string, HeaderLegend | null>();
		const read = (header: string) => {
			let found = cache.get(header);
			if (found === undefined) {
				found = isTitleHeader(header) ? null : parseHeader(header, known);
				cache.set(header, found);
			}
			return found;
		};
		for (let number = 1; number <= last; number++) {
			const line = doc.line(number);
			const header = getSectionHeader(line.text);
			if (header) legend = read(header);
			if (number < first) continue;
			if (!line.text) continue;
			const spans = markLine(line.text, header ? legend : undefined, singerOf);
			for (const span of spans) {
				if (span.to <= span.from) continue;
				if (span.kind === "tag" && !touched.has(number)) {
					// No widget: the characters are still there, just without a width.
					const gone = Decoration.replace({}).range(
						line.from + span.from,
						line.from + span.to,
					);
					hidden.push(gone);
					out.push(gone);
					continue;
				}
				const names = [markClass[span.kind]];
				if (
					span.kind === "name" &&
					span.singer !== undefined &&
					span.singer >= 0
				)
					names.push(classes.hues[hueOf(span.singer)]);
				out.push(
					Decoration.mark({
						class: names.join(" "),
						attributes:
							span.kind === "notReadable" ? { title: notReadable } : undefined,
					}).range(line.from + span.from, line.from + span.to),
				);
			}
			if (header) continue;
			const who = lineSingers(legend, line.text);
			if (!who) continue;
			const owner =
				!who.mixed && who.names.length === 1 ? singerOf(who.names[0]) : -1;
			// One singer's line takes their colour; a group's, or a line in several
			// looks, gets the neutral edge, and the hover says who.
			const tint =
				owner >= 0
					? classes.hues[hueOf(owner)]
					: who.mixed || who.names.length > 1
						? classes.unison
						: "";
			out.push(
				Decoration.line({
					class: tint ? `${classes.line} ${tint}` : "",
					attributes: {
						title: who.names.join(who.mixed ? ", " : " & "),
					},
				}).range(line.from),
			);
		}
		return {
			all: Decoration.set(out, true),
			hidden: Decoration.set(hidden, true),
		};
	};

	return [
		plainHeaders.of(true),
		ViewPlugin.fromClass(
			class {
				decorations: DecorationSet;
				/** The tags that are out of sight, so the cursor steps over each whole. */
				hidden: DecorationSet;
				constructor(view: EditorView) {
					const built = build(view);
					this.decorations = built.all;
					this.hidden = built.hidden;
				}
				update(update: ViewUpdate) {
					if (
						update.docChanged ||
						update.viewportChanged ||
						update.selectionSet
					) {
						const built = build(update.view);
						this.decorations = built.all;
						this.hidden = built.hidden;
					}
				}
			},
			{
				decorations: (plugin) => plugin.decorations,
				provide: (plugin) =>
					EditorView.atomicRanges.of(
						(view) => view.plugin(plugin)?.hidden ?? Decoration.none,
					),
			},
		),
	];
}
