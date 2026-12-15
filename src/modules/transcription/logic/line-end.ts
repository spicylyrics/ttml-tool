/*
 * No comma, full stop or ellipsis at the end of a lyric line, in any script.
 * The mark counts at the end of the visible text, so it is found under a
 * closing bracket, quote or voice tag too. Question and exclamation marks
 * stay, in every width, and so does the period of a Latin abbreviation.
 *
 * Left out because it isn't certain they end a lyric line the same way: the
 * Ethiopic comma, the Armenian comma and Greek `;` (a question mark), as well
 * as the Arabic `؟` (also a question mark).
 */

/** Full stops: Latin, CJK, halfwidth and fullwidth, Devanagari, Urdu, Armenian, Ethiopic. */
const STOPS = ".。｡．।॥۔։።";
/** Commas: Latin, CJK, halfwidth and fullwidth, Arabic, small. */
const COMMAS = ",、､，،﹐";
/** Ellipses: the single character forms; runs of dots are runs of stops. */
const ELLIPSES = "…⋯";
const MARKS = `[${STOPS}${COMMAS}${ELLIPSES}]`;

/** What can close a line after its last word: voice tags, brackets, quotes. */
const CLOSER = String.raw`(?:<\/[ib]>|[)）」』】"”’])`;
const END = new RegExp(`^(.*?)(${MARKS}+)((?:\\s*${CLOSER})*)\\s*$`, "su");

/** `a.k.a`, `p.m` and the like: single Latin letters split by periods. */
const DOTTED = /(?:^|[\s(>])(?:\p{Script=Latin}\.)+\p{Script=Latin}$/u;
const TITLES = /(?:^|[\s(>])(?:mr|mrs|ms|dr|jr|sr|st|vs)$/iu;

function strip(row: string): string {
	const found = END.exec(row);
	if (!found) return row;
	const [, before, marks, closers] = found;
	// What is left must still hold a word, so a row of dots isn't emptied.
	if (!/[\p{L}\p{N}]/u.test(before)) return row;
	if (marks === "." && (DOTTED.test(before) || TITLES.test(before))) return row;
	return `${before.replace(/\s+$/, "")}${closers}`;
}

/** The row without its closing comma, full stop or ellipsis. */
export function stripLineEnd(row: string): string {
	let current = row;
	// `「歌う。」、` has two; each pass takes the last.
	for (let i = 0; i < 4; i++) {
		const next = strip(current);
		if (next === current) break;
		current = next;
	}
	return current;
}
