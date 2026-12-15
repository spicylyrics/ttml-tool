/*
 * A draft romanization of the original's lines. Lyrics mix scripts, so each
 * run of one is read on its own; tags, parentheses and Latin stay as written.
 */
import { capitalizeStart } from "$/modules/project/logic/genius-text";
import {
	detectSongLanguage,
	lineLanguage,
	type SongLanguage,
} from "$/modules/romanization/language";
import type { LyricLine } from "$/types/ttml";
import { stripLineEnd } from "./line-end";

export type Romanize = (
	text: string,
	language: SongLanguage,
) => Promise<string>;

/** One script's words, with the spaces between them. */
const RUN =
	/(?:[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ーｰ々〜～]+(?:[ 　]*[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ーｰ々〜～]+)*)|(?:\p{Script=Hangul}+(?:[ 　]*\p{Script=Hangul}+)*)|(?:\p{Script=Cyrillic}+(?:[ 　'’-]*\p{Script=Cyrillic}+)*)|(?:\p{Script=Greek}+(?:[ 　'’-]*\p{Script=Greek}+)*)/gu;

const PUNCTUATION: Record<string, string> = {
	"、": ", ",
	"。": ". ",
	"！": "! ",
	"？": "? ",
	"（": " (",
	"）": ") ",
	"「": ' "',
	"」": '" ',
	"『": ' "',
	"』": '" ',
	"　": " ",
	"，": ", ",
};

const latinPunctuation = (text: string) =>
	text.replace(/[、。！？（）「」『』　，]/g, (char) => PUNCTUATION[char]);

/** The song's language, for lines written only in Han characters. */
export function songLanguage(rows: readonly string[]): SongLanguage {
	const lines = rows.map((row) => ({ words: [{ word: row }] }) as LyricLine);
	return detectSongLanguage(lines) ?? "zh";
}

/** A line as a romanized page writes it, or "" if it has nothing to read. */
export async function romanizeRow(
	row: string,
	language: SongLanguage,
	romanize: Romanize,
): Promise<string> {
	const parts: string[] = [];
	let last = 0;
	let read = false;
	for (const match of row.matchAll(RUN)) {
		const [run] = match;
		const own = lineLanguage(run, language);
		if (!own) continue;
		const before = row.slice(last, match.index);
		const romanized = (await romanize(run, own)).trim();
		if (!romanized) continue;
		read = true;
		parts.push(latinPunctuation(before));
		// Two scripts written without a space still make two words.
		if (/[\p{L}\p{N}]$/u.test(parts.join(""))) parts.push(" ");
		parts.push(romanized);
		last = match.index + run.length;
		if (/^[\p{L}\p{N}]/u.test(row.slice(last))) parts.push(" ");
	}
	if (!read) return "";
	parts.push(latinPunctuation(row.slice(last)));
	const text = parts
		.join("")
		.replace(/ {2,}/g, " ")
		.replace(/ ([,.!?)])/g, "$1")
		.replace(/\( /g, "(")
		.trim();
	// The original's closing comma or dots are not carried over.
	return capitalizeStart(stripLineEnd(text));
}

/**
 * Fills the empty rows of a romanization from the lines they stand for. Rows
 * with anything in them are never touched.
 */
export async function romanizeEmptyRows(
	current: string,
	originals: readonly string[],
	language: SongLanguage,
	romanize: Romanize,
): Promise<Map<number, string>> {
	const rows = current.split("\n");
	const filled = new Map<number, string>();
	for (let row = 0; row < rows.length; row++) {
		if (rows[row].trim() || !originals[row]) continue;
		const text = await romanizeRow(originals[row], language, romanize);
		if (text) filled.set(row, text);
	}
	return filled;
}
