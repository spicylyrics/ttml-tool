/*
 * No comma, period or ellipsis at the end of a lyric line. The punctuation
 * counts at the end of the visible text, so it is found under a closing
 * `</i>`, `</b>` or `)` too. `?` and `!` stay, and so does the period of an
 * abbreviation.
 */

/** The closers a line can end in, after its last word. */
const CLOSERS = String.raw`(?:\s*(?:<\/[ib]>|\)))*`;
const END = new RegExp(`^(.*?)([,.…]+)(${CLOSERS})\\s*$`, "su");

/** `a.k.a`, `p.m` and the like: single letters split by periods. */
const DOTTED = /(?:^|[\s(>])(?:\p{L}\.)+\p{L}$/u;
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

/** The row without its closing comma, period or ellipsis. */
export function stripLineEnd(row: string): string {
	let current = row;
	// `(Yeah.),` has two; each pass takes the last.
	for (let i = 0; i < 4; i++) {
		const next = strip(current);
		if (next === current) break;
		current = next;
	}
	return current;
}
