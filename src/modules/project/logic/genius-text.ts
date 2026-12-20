/*
 * The parts of Genius's transcription guides that can be applied without
 * judging the words: apostrophes, capitals and section headers. Spelling,
 * numbers and punctuation choices stay with the transcriber.
 */
import { normalizeSectionHeader } from "$/modules/lyric-editor/utils/section-system.ts";

export interface TextSection<Row = string> {
	header?: string;
	rows: Row[];
}

// Leading punctuation and the <i> and <b> voice tags are skipped, so the "i" of
// a tag is never taken for the first letter. A digit first ("24 hours") or a
// camel-cased word ("iPhone") is left alone.
const FIRST_LETTER =
	/^((?:<\/?[ib]>|<(?!\/?[ib]>)|[^\p{L}\p{N}<])*)(\p{Ll})(?!\p{Lu})/u;
const AD_LIB_FIRST_LETTER =
	/(\((?:<\/?[ib]>|<(?!\/?[ib]>)|[^\p{L}\p{N}()<])*)(\p{Ll})(?!\p{Lu})/gu;

const upper = (_match: string, lead: string, letter: string) =>
	lead + letter.toUpperCase();

/** Typewriter apostrophes and quotes. */
export const straightQuotes = (text: string) =>
	text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

export const singleExclamation = (text: string) => text.replace(/!{2,}/g, "!");

export const capitalizeStart = (text: string) =>
	text.replace(FIRST_LETTER, upper);

export const capitalizeAdLibs = (text: string) =>
	text.replace(AD_LIB_FIRST_LETTER, upper);

/**
 * One lyric row: typewriter apostrophes and quotes, a single exclamation mark,
 * and a capital to start the row and each ad-lib.
 */
export const geniusLine = (text: string) =>
	capitalizeAdLibs(capitalizeStart(singleExclamation(straightQuotes(text))));

// Genius numbers verses only.
const UNNUMBERED = new Set([
	"intro",
	"pre-chorus",
	"chorus",
	"post-chorus",
	"refrain",
	"bridge",
	"interlude",
	"outro",
]);

/** The type before any `: Artist`, and the rest of the header. */
export const splitHeader = (header: string) => {
	const [, type, rest] = /^\[([^:\]]*)(.*)\]$/s.exec(header) ?? [];
	return type === undefined ? undefined : { type: type.trim(), rest };
};

/** One header the way Genius writes it. */
export function geniusHeader(header: string, singleVerse: boolean): string {
	const parts = splitHeader(header);
	const category = normalizeSectionHeader(header)?.category;
	if (!parts || !category) return header;
	let { type } = parts;
	// Genius retired [Hook].
	if (/^hook\b/i.test(type)) type = type.replace(/^hook/i, "Chorus");
	const unnumbered =
		UNNUMBERED.has(category) ||
		category === "hook" ||
		(category === "verse" && singleVerse);
	if (unnumbered) type = type.replace(/\s+(\d+|[IVX]+)$/, "");
	return `[${type}${parts.rest}]`;
}

/**
 * Headers the way Genius writes them, with a part that repeats right away
 * kept under one header with no blank row.
 */
export function geniusSections<Row>(
	sections: readonly TextSection<Row>[],
	/** A row's words, to tell a repeated verse from a second one. */
	textOf: (row: Row) => string = String,
): TextSection<Row>[] {
	const verses = new Set(
		sections
			.filter(
				(section) =>
					section.header &&
					normalizeSectionHeader(section.header)?.category === "verse",
			)
			.map((section) => section.rows.map(textOf).join("\n")),
	);
	const result: TextSection<Row>[] = [];
	for (const section of sections) {
		const header =
			section.header && geniusHeader(section.header, verses.size < 2);
		const last = result[result.length - 1];
		if (header && last?.header === header) last.rows.push(...section.rows);
		else result.push({ header, rows: [...section.rows] });
	}
	return result;
}
