/*
 * What the Transcribe editor draws on top of the plain text, and nothing it
 * changes: headers stay ordinary text you type into, with their brackets muted;
 * `<i>` and `<b>` show their effect while the tags stay in the text, hidden
 * except where the cursor is; the text each singer has is tinted, a segment at
 * a time, since one line can hold several singers; and what is wrong is
 * underlined. Everything here is a mark, so the text, the cursor and the
 * layout behave as they do without it.
 */
import {
	type Extension,
	type Range,
	StateEffect,
	StateField,
	type Text,
} from "@codemirror/state";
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
	/** A singer's name in a header. */
	| "name"
	/** A stretch of a lyric line sung by one singer or a group. */
	| "tint";

export interface MarkSpan {
	/** Offsets in the line. */
	from: number;
	to: number;
	kind: MarkKind;
	/** The singer a name belongs to, as an index into the list; -1 for none. */
	singer?: number;
	/** For a `tint`: who sings it, as places in the list, and by name. */
	singers?: number[];
	names?: string[];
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
	// A header that can't be read has no singers to tint; it is underlined as a
	// problem instead.
	if (colon < 0 || !legend?.valid) return spans;
	for (const voice of legend.voices)
		for (const span of voice.spans)
			spans.push({
				from: lead + source[span.start],
				to: lead + source[span.end - 1] + 1,
				kind: "name",
				singer: singerOf(span.name),
				singers: [singerOf(span.name)],
				names: [span.name],
			});
	return spans;
}

/**
 * The stretches of a lyric line to tint, by the section's header: each run in
 * one look gets the singer, or the group, written in that look. Spaces and
 * punctuation around a run are left out, and so are runs with no letter or
 * digit, so `(<b>oh</b>)` tints the `oh` only. A section with one voice
 * tints nothing: whose line is it, if not theirs.
 */
function tintSpans(
	line: string,
	legend: HeaderLegend,
	singerOf: (name: string) => number,
): MarkSpan[] {
	if (!legend.valid || legend.voices.length < 2) return [];
	const { plain, marks } = readVoices(line);
	const source = sourceOf(line);
	const spans: MarkSpan[] = [];
	let start = 0;
	const close = (end: number) => {
		let from = start;
		let to = end;
		while (from < to && /[\s\p{P}]/u.test(plain[from])) from++;
		while (to > from && /[\s\p{P}]/u.test(plain[to - 1])) to--;
		if (to <= from || !/[\p{L}\p{N}]/u.test(plain.slice(from, to))) return;
		const voice = legend.voices.find(({ style }) => style === marks[from]);
		if (!voice) return;
		spans.push({
			from: source[from],
			to: source[to - 1] + 1,
			kind: "tint",
			singers: voice.names.map(singerOf),
			names: voice.names,
		});
	};
	for (let index = 1; index <= plain.length; index++) {
		const joined =
			index < plain.length &&
			marks[index] === marks[index - 1] &&
			source[index] === source[index - 1] + 1;
		if (joined) continue;
		close(index);
		start = index;
	}
	return spans;
}

/**
 * The marks of one line, as offsets in it. A header passes its own legend; a
 * lyric line passes the legend of the section it is in.
 */
export function markLine(
	line: string,
	legend?: HeaderLegend | null,
	singerOf: (name: string) => number = () => -1,
): MarkSpan[] {
	const spans = voiceSpans(line);
	if (legend !== undefined) {
		if (getSectionHeader(line))
			spans.push(...headerSpans(line, legend, singerOf));
		else if (legend) spans.push(...tintSpans(line, legend, singerOf));
	}
	return spans.sort((a, b) => a.from - b.from || b.to - a.to);
}

export interface MarkClasses {
	bracket: string;
	type: string;
	tag: string;
	italic: string;
	bold: string;
	boldItalic: string;
	/** The tint behind a singer's text; its colour comes from one of `hues`. */
	tint: string;
	/** A singer's name in a header: the tint with even room around the name. */
	name: string;
	/** What is wrong: a dotted red underline. */
	problem: string;
	/** One per colour, `HUES` of them. */
	hues: readonly string[];
}

/** The colour of the singer at a place in the list. */
export const hueOf = (index: number) => index % HUES;

/**
 * Where something is wrong, in a row of the text: the row as it was read, so
 * a mark isn't put on a row that has changed since.
 */
export interface ProblemMark {
	row: number;
	text: string;
	from: number;
	to: number;
	title: string;
}

/** Tells an editor where its text is wrong. */
export const setProblemMarks = StateEffect.define<readonly ProblemMark[]>();

function problemDecorations(
	doc: Text,
	marks: readonly ProblemMark[],
	className: string,
): DecorationSet {
	// Two problems on the same stretch share one hover.
	const stretches = new Map<
		string,
		{ from: number; to: number; titles: string[] }
	>();
	for (const mark of marks) {
		if (mark.row >= doc.lines) continue;
		const line = doc.line(mark.row + 1);
		if (line.text !== mark.text) continue;
		const from = line.from + Math.max(0, mark.from);
		const to = line.from + Math.min(line.length, mark.to);
		if (to <= from) continue;
		const key = `${from}:${to}`;
		const entry = stretches.get(key) ?? { from, to, titles: [] };
		if (!entry.titles.includes(mark.title)) entry.titles.push(mark.title);
		stretches.set(key, entry);
	}
	return Decoration.set(
		[...stretches.values()].map(({ from, to, titles }) =>
			Decoration.mark({
				class: className,
				attributes: { title: titles.join("\n") },
			}).range(from, to),
		),
		true,
	);
}

export interface TranscriptMarksOptions {
	singers: readonly Singer[];
	/** Which of a singer's names this text uses. */
	kind: NameKind;
	classes: MarkClasses;
}

/** The background of a group: a band of each singer's tint, top to bottom. */
function bands(hues: number[]): string {
	const size = 100 / hues.length;
	const stops = hues.map(
		(hue, index) =>
			`var(--tint-${hue}) ${index * size}% ${(index + 1) * size}%`,
	);
	return `background-image: linear-gradient(to bottom, ${stops.join(", ")})`;
}

export function transcriptMarks({
	singers,
	kind,
	classes,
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
		name: classes.tint,
		tint: classes.tint,
	};

	/** The decoration for a tinted stretch, or none when nobody in it is known. */
	const tintMark = (span: MarkSpan) => {
		const own = span.kind === "name" ? `${classes.name} ` : "";
		const hues = [
			...new Set((span.singers ?? []).filter((i) => i >= 0).map(hueOf)),
		];
		if (!hues.length) return;
		const title = (span.names ?? []).join(" & ");
		return hues.length === 1
			? Decoration.mark({
					class: `${own}${classes.tint} ${classes.hues[hues[0]]}`,
					attributes: { title },
				})
			: Decoration.mark({
					class: `${own}${classes.tint}`,
					attributes: { title, style: bands(hues) },
				});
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
			const spans = markLine(line.text, legend, singerOf);
			for (const span of spans) {
				if (span.to <= span.from) continue;
				const from = line.from + span.from;
				const to = line.from + span.to;
				if (span.kind === "tag" && !touched.has(number)) {
					// No widget: the characters are still there, just without a width.
					const gone = Decoration.replace({}).range(from, to);
					hidden.push(gone);
					out.push(gone);
					continue;
				}
				const mark =
					span.kind === "name" || span.kind === "tint"
						? tintMark(span)
						: Decoration.mark({ class: markClass[span.kind] });
				if (mark) out.push(mark.range(from, to));
			}
		}
		return {
			all: Decoration.set(out, true),
			hidden: Decoration.set(hidden, true),
		};
	};

	const problems = StateField.define<DecorationSet>({
		create: () => Decoration.none,
		update(value, transaction) {
			let next = value.map(transaction.changes);
			for (const effect of transaction.effects)
				if (effect.is(setProblemMarks))
					next = problemDecorations(
						transaction.state.doc,
						effect.value,
						classes.problem,
					);
			return next;
		},
		provide: (field) => EditorView.decorations.from(field),
	});

	return [
		plainHeaders.of(true),
		problems,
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
