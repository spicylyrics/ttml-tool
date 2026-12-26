/*
 * Where a row is wrong, found by comparing it with the row its fix gives: the
 * characters the fix takes away or changes. A row too long to compare in full
 * gets the one stretch between the first and the last difference.
 */

/** Rows past this many cells of comparison fall back to the one stretch. */
const MAX_CELLS = 250_000;

export type Span = [from: number, to: number];

/** The ranges of `row` that are gone from `fixed`, as offsets in `row`. */
export function changedRanges(row: string, fixed: string): Span[] {
	if (row === fixed) return [];
	const a = Array.from(row);
	const b = Array.from(fixed);
	if (a.length * b.length > MAX_CELLS) return [stretch(a, b)];
	// Longest common subsequence; what it leaves out of `row` is what changed.
	const width = b.length + 1;
	const table = new Uint16Array((a.length + 1) * width);
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--)
			table[i * width + j] =
				a[i] === b[j]
					? table[(i + 1) * width + j + 1] + 1
					: Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
	const kept = new Array<boolean>(a.length).fill(false);
	for (let i = 0, j = 0; i < a.length && j < b.length; ) {
		if (a[i] === b[j]) {
			kept[i] = true;
			i++;
			j++;
		} else if (table[(i + 1) * width + j] >= table[i * width + j + 1]) i++;
		else j++;
	}
	// Offsets count UTF-16 units, as the editor does.
	const ranges: Span[] = [];
	let offset = 0;
	let open = -1;
	a.forEach((char, index) => {
		if (!kept[index] && open < 0) open = offset;
		if (kept[index] && open >= 0) {
			ranges.push([open, offset]);
			open = -1;
		}
		offset += char.length;
	});
	if (open >= 0) ranges.push([open, offset]);
	// A word replaced by another shares a letter or two; that is one place.
	return ranges.reduce<Span[]>((merged, range) => {
		const last = merged[merged.length - 1];
		if (last && range[0] - last[1] <= 1) last[1] = range[1];
		else merged.push([...range]);
		return merged;
	}, []);
}

function stretch(a: string[], b: string[]): Span {
	let start = 0;
	while (start < a.length && start < b.length && a[start] === b[start]) start++;
	let end = 0;
	while (
		end < a.length - start &&
		end < b.length - start &&
		a[a.length - 1 - end] === b[b.length - 1 - end]
	)
		end++;
	const units = (chars: string[]) => chars.join("").length;
	return [units(a.slice(0, start)), units(a.slice(0, a.length - end))];
}
