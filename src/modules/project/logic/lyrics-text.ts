import type { LyricLine, TTMLLyric } from "$/types/ttml.ts";
import { geniusLine, geniusSections, type TextSection } from "./genius-text.ts";

export type BackgroundPlacement = "inline" | "ownLine" | "omit";
export type LyricsTextLines = "original" | "translation" | "romanization";

export interface LyricsTextOptions {
	/** Each section's `[Header]` on its own row. */
	headers: boolean;
	/** A blank row between sections. */
	sectionGaps: boolean;
	/** In parentheses after their line, in parentheses on their own row, or left out. */
	background: BackgroundPlacement;
	/**
	 * Which text each line shows. A translation or romanization replaces the
	 * line, the way Genius gives them their own page; a line without one keeps
	 * its original text.
	 */
	lines: LyricsTextLines;
	/** With a translation or romanization: the original line above each one. */
	keepOriginal: boolean;
	/**
	 * Genius markup for who sings, only in sections with more than one singer:
	 * the second in `<i>`, the third in `<b>`, the fourth in both.
	 */
	voiceTags: boolean;
	/** Genius's transcription rules for capitals, apostrophes and headers. */
	geniusRules: boolean;
}

export type LyricsTextStyle = "plain" | "genius";

export const LYRICS_TEXT_STYLES: Record<LyricsTextStyle, LyricsTextOptions> = {
	plain: {
		headers: false,
		sectionGaps: true,
		background: "inline",
		lines: "original",
		keepOriginal: false,
		voiceTags: false,
		geniusRules: false,
	},
	// Genius keeps headers and puts background vocals in parentheses.
	genius: {
		headers: true,
		sectionGaps: true,
		background: "inline",
		lines: "original",
		keepOriginal: false,
		voiceTags: true,
		geniusRules: true,
	},
};

/** What a style sets. Which text the lines show is chosen apart from it. */
export const STYLE_KEYS = [
	"headers",
	"sectionGaps",
	"background",
	"voiceTags",
	"geniusRules",
] as const satisfies readonly (keyof LyricsTextOptions)[];

/** The style these options match, if any. */
export function styleOf(options: LyricsTextOptions): LyricsTextStyle | null {
	const keys = STYLE_KEYS;
	for (const [style, preset] of Object.entries(LYRICS_TEXT_STYLES))
		if (keys.every((key) => preset[key] === options[key]))
			return style as LyricsTextStyle;
	return null;
}

/** Saved options, with fields added since they were saved filled in. */
export function resolveOptions(
	saved: Partial<LyricsTextOptions>,
): LyricsTextOptions {
	const options = { ...LYRICS_TEXT_STYLES.plain, ...saved };
	// Only the Genius style turned headers on before the rules existed.
	if (saved.geniusRules === undefined && saved.headers) {
		options.geniusRules = true;
		// An untouched Genius style picks up its singer marks too.
		if (saved.sectionGaps && saved.background === "inline")
			options.voiceTags = true;
	}
	return options;
}

const VOICE_TAGS = [
	(text: string) => text,
	(text: string) => `<i>${text}</i>`,
	(text: string) => `<b>${text}</b>`,
	(text: string) => `<i><b>${text}</b></i>`,
];

/** Who sings each line: the main singer, or whoever takes the duet part. */
function singersOf(lines: LyricLine[]): Map<LyricLine, string> {
	const singers = new Map<LyricLine, string>();
	let lead: LyricLine | undefined;
	for (const line of lines) {
		if (!line.isBG) lead = line;
		// Background vocals have no singer of their own, so they follow their line.
		const source = line.isBG && lead?.isDuet === line.isDuet ? lead : line;
		singers.set(
			line,
			!source.isDuet
				? "v1"
				: source.agent && source.agent !== "v1"
					? source.agent
					: "v2",
		);
	}
	return singers;
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

const inParentheses = (text: string) =>
	text.startsWith("(") && text.endsWith(")") ? text : `(${text})`;

/** One printed line: its original text and the text that replaces it. */
interface Row {
	original: Part[];
	shown: Part[];
	fromMain: boolean;
}

/** A piece of a printed line: who sings it, and its text. */
type Part = [singer: string, text: string];

/**
 * The lyrics as plain text: whole words with no syllable splits, background
 * vocals in parentheses, and section headers, gaps and the line text as the
 * options say. Lines with no words are skipped.
 */
export function lyricsToText(
	lyrics: TTMLLyric,
	options: LyricsTextOptions,
): string {
	const labels = new Map(
		(lyrics.sections ?? []).map((section) => [section.id, section.label]),
	);
	const replacement = (line: LyricLine) =>
		options.lines === "translation"
			? clean(line.translatedLyric)
			: options.lines === "romanization"
				? clean(line.romanLyric)
				: "";
	const singers = singersOf(lyrics.lyricLines);
	// The main singer first, then the others as they come in.
	const order = [...new Set(["v1", ...singers.values()])];
	const format = options.geniusRules ? geniusLine : (text: string) => text;
	const blocks: TextSection<Row>[] = [];
	let blockKey: string | undefined;

	for (const line of lyrics.lyricLines) {
		const original = clean(line.words.map((word) => word.word).join(""));
		if (!original) continue;
		if (line.isBG && options.background === "omit") continue;
		const shown = replacement(line) || original;
		const key = line.sectionId ?? "";
		let block = blocks[blocks.length - 1];
		if (!block || key !== blockKey) {
			block = {
				header: line.sectionId
					? (labels.get(line.sectionId) ?? line.geniusHeader)
					: undefined,
				rows: [],
			};
			blocks.push(block);
			blockKey = key;
		}
		const singer = singers.get(line) ?? "v1";
		const last = block.rows[block.rows.length - 1];
		const mark = (text: string) =>
			format(line.isBG ? inParentheses(text) : text);
		if (line.isBG && options.background === "inline" && last?.fromMain) {
			last.original.push([singer, mark(original)]);
			last.shown.push([singer, mark(shown)]);
			continue;
		}
		block.rows.push({
			original: [[singer, mark(original)]],
			shown: [[singer, mark(shown)]],
			fromMain: !line.isBG,
		});
	}

	const replaced = options.lines !== "original";
	const textOf = (row: Row) => row.original.map(([, text]) => text).join(" ");
	// Merged first, so a part that repeats with another singer still marks them.
	const sections = (
		options.geniusRules
			? geniusSections(
					blocks.map((block) => ({
						...block,
						header: options.headers ? block.header : undefined,
					})),
					textOf,
				)
			: blocks
	).map((section) => {
		const present = order.filter((singer) =>
			section.rows.some((row) => row.original.some(([by]) => by === singer)),
		);
		// The header names a lone singer, so only shared sections are marked.
		const print = (parts: Part[]) =>
			parts
				.map(([singer, text]) => {
					const rank = options.voiceTags ? present.indexOf(singer) : 0;
					return (VOICE_TAGS[rank] ?? VOICE_TAGS[0])(text);
				})
				.join(" ");
		return {
			header: options.headers ? section.header : undefined,
			rows: section.rows.flatMap((row) => {
				const original = print(row.original);
				const shown = print(row.shown);
				return replaced && options.keepOriginal && shown !== original
					? [original, shown]
					: [shown];
			}),
		};
	});

	return sections
		.map((section) =>
			section.header ? [section.header, ...section.rows] : section.rows,
		)
		.filter((rows) => rows.length > 0)
		.map((rows) => rows.join("\n"))
		.join(options.sectionGaps ? "\n\n" : "\n");
}
