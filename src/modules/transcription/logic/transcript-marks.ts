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
	type EditorView,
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
import { BOLD, ITALIC, lineVoice, readVoices } from "./voice-tags";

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

/** The single name a line belongs to, or the group that sings it together. */
export function lineSingers(
	legend: HeaderLegend | null | undefined,
	line: string,
): string[] | undefined {
	if (!legend?.valid || !line.trim() || getSectionHeader(line)) return;
	const voice = lineVoice(line);
	if (voice === undefined) return;
	return legend.voices.find(({ style }) => style === voice)?.names;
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

	const build = (view: EditorView): DecorationSet => {
		const { doc } = view.state;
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
			const names = lineSingers(legend, line.text);
			if (!names) continue;
			const owner = names.length === 1 ? singerOf(names[0]) : -1;
			const tint =
				names.length > 1
					? classes.unison
					: owner >= 0
						? classes.hues[hueOf(owner)]
						: "";
			out.push(
				Decoration.line({
					class: tint ? `${classes.line} ${tint}` : "",
					attributes: { title: names.join(" & ") },
				}).range(line.from),
			);
		}
		return Decoration.set(out, true);
	};

	return [
		plainHeaders.of(true),
		ViewPlugin.fromClass(
			class {
				decorations: DecorationSet;
				constructor(view: EditorView) {
					this.decorations = build(view);
				}
				update(update: ViewUpdate) {
					if (update.docChanged || update.viewportChanged)
						this.decorations = build(update.view);
				}
			},
			{ decorations: (plugin) => plugin.decorations },
		),
	];
}
