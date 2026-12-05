import type { LyricLine, TTMLLyric } from "$/types/ttml.ts";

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
	/** Genius markup for who sings: `<b>` around duet lines, `<i>` around background vocals. */
	voiceTags: boolean;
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
	},
	// Genius keeps headers and puts background vocals in parentheses.
	genius: {
		headers: true,
		sectionGaps: true,
		background: "inline",
		lines: "original",
		keepOriginal: false,
		voiceTags: false,
	},
};

/** What a style sets. Which text the lines show is chosen apart from it. */
export const STYLE_KEYS = [
	"headers",
	"sectionGaps",
	"background",
	"voiceTags",
] as const satisfies readonly (keyof LyricsTextOptions)[];

/** The style these options match, if any. */
export function styleOf(options: LyricsTextOptions): LyricsTextStyle | null {
	const keys = STYLE_KEYS;
	for (const [style, preset] of Object.entries(LYRICS_TEXT_STYLES))
		if (keys.every((key) => preset[key] === options[key]))
			return style as LyricsTextStyle;
	return null;
}

const clean = (text: string) => text.replace(/\s+/g, " ").trim();

const inParentheses = (text: string) =>
	text.startsWith("(") && text.endsWith(")") ? text : `(${text})`;

/** One printed line: its original text and the text that replaces it. */
interface Row {
	original: string;
	shown: string;
	fromMain: boolean;
}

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
	// Background vocals in italics, duet lines (background or not) in bold.
	const tagged = (line: LyricLine, text: string) => {
		if (!options.voiceTags) return text;
		const italic = line.isBG ? `<i>${text}</i>` : text;
		return line.isDuet ? `<b>${italic}</b>` : italic;
	};
	const blocks: { header?: string; rows: Row[] }[] = [];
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
		const last = block.rows[block.rows.length - 1];
		const mark = (text: string) =>
			tagged(line, line.isBG ? inParentheses(text) : text);
		if (line.isBG && options.background === "inline" && last?.fromMain) {
			last.original = `${last.original} ${mark(original)}`;
			last.shown = `${last.shown} ${mark(shown)}`;
			continue;
		}
		block.rows.push({
			original: mark(original),
			shown: mark(shown),
			fromMain: !line.isBG,
		});
	}

	const replaced = options.lines !== "original";
	return blocks
		.map((block) => {
			const rows = block.rows.flatMap((row) =>
				replaced && options.keepOriginal && row.shown !== row.original
					? [row.original, row.shown]
					: [row.shown],
			);
			return options.headers && block.header ? [block.header, ...rows] : rows;
		})
		.filter((rows) => rows.length > 0)
		.map((rows) => rows.join("\n"))
		.join(options.sectionGaps ? "\n\n" : "\n");
}
