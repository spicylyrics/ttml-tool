/*
 * The `<i>` and `<b>` voice tags in the typed text. A row is read into its
 * characters and who each is formatted as, and written back one way: italic
 * outside bold, and no tag left open across rows.
 */
import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";

export const ITALIC = 1;
export const BOLD = 2;

/** The one formatting all of a line's letters share; undefined when mixed. */
export function lineVoice(line: string): number | undefined {
	const { plain, marks } = readVoices(line);
	const voices = new Set(marks.filter((_, index) => !/\s/.test(plain[index])));
	return voices.size === 1 ? [...voices][0] : undefined;
}

const TAG = /^<(\/?)([ib])>/i;

/** Text without its voice tags, and the formatting of each character. */
export interface Voiced {
	plain: string;
	marks: number[];
	/** For each position in the source, the position it has in `plain`. */
	at: number[];
}

export function readVoices(source: string): Voiced {
	let plain = "";
	const marks: number[] = [];
	const at: number[] = [];
	let open = 0;
	for (let index = 0; index < source.length; ) {
		const tag = TAG.exec(source.slice(index, index + 4));
		if (tag) {
			const bit = tag[2].toLowerCase() === "i" ? ITALIC : BOLD;
			open = tag[1] ? open & ~bit : open | bit;
			for (let i = 0; i < tag[0].length; i++) at[index++] = plain.length;
			continue;
		}
		at[index] = plain.length;
		plain += source[index];
		// A line break carries what is still open, to show a tag spans rows.
		marks.push(open);
		index++;
	}
	at[source.length] = plain.length;
	return { plain, marks, at };
}

/** One row with its tags written out. */
export function writeVoices(plain: string, marks: readonly number[]) {
	let out = "";
	let italic = false;
	let bold = false;
	/** Where each character starts and ends in `out`. */
	const starts: number[] = [];
	const ends: number[] = [];
	for (let index = 0; index < plain.length; index++) {
		const wantItalic = !!(marks[index] & ITALIC);
		const wantBold = !!(marks[index] & BOLD);
		// Bold sits inside italic, so it closes first when italic changes.
		if (bold && (!wantBold || italic !== wantItalic)) {
			out += "</b>";
			bold = false;
		}
		if (italic && !wantItalic) {
			out += "</i>";
			italic = false;
		}
		if (!italic && wantItalic) {
			out += "<i>";
			italic = true;
		}
		if (!bold && wantBold) {
			out += "<b>";
			bold = true;
		}
		starts.push(out.length);
		out += plain[index];
		ends.push(out.length);
	}
	if (bold) out += "</b>";
	if (italic) out += "</i>";
	return { out, starts, ends };
}

export interface VoiceEdit {
	from: number;
	to: number;
	insert: string;
	/** Where the selection lands in the new text. */
	anchor: number;
	head: number;
}

/**
 * Italicises or bolds the selection, or the cursor's whole row without one, and
 * takes it off again when all of it already has it. Headers are only touched by
 * a selection inside one. Null when there is nothing to format.
 */
export function toggleVoice(
	text: string,
	from: number,
	to: number,
	bit: typeof ITALIC | typeof BOLD,
): VoiceEdit | null {
	const { plain, marks, at } = readVoices(text);
	const caret = from === to;
	const rowStarts = [0];
	for (let index = 0; index < plain.length; index++)
		if (plain[index] === "\n") rowStarts.push(index + 1);
	const rowEnd = (row: number) => (rowStarts[row + 1] ?? plain.length + 1) - 1;
	const rowOf = (position: number) => {
		let row = 0;
		while (rowStarts[row + 1] <= position) row++;
		return row;
	};

	let start = at[from];
	let end = at[to];
	if (caret) {
		const row = rowOf(start);
		start = rowStarts[row];
		end = rowEnd(row);
	}
	const first = rowOf(start);
	const last = rowOf(Math.max(start, end - 1));

	const targets: number[] = [];
	for (let row = first; row <= last; row++) {
		const line = plain.slice(rowStarts[row], rowEnd(row));
		if (getSectionHeader(line.trim()) && (caret || first !== last)) continue;
		let a = Math.max(start, rowStarts[row]);
		let z = Math.min(end, rowEnd(row));
		while (a < z && /\s/.test(plain[a])) a++;
		while (z > a && /\s/.test(plain[z - 1])) z--;
		for (let index = a; index < z; index++) targets.push(index);
	}
	if (!targets.length) return null;
	const remove = targets.every((index) => marks[index] & bit);
	for (const index of targets)
		marks[index] = remove ? marks[index] & ~bit : marks[index] | bit;

	// Rows joined by a tag left open are rewritten together.
	let top = first;
	while (top > 0 && marks[rowStarts[top] - 1]) top--;
	let bottom = last;
	while (rowStarts[bottom + 1] !== undefined && marks[rowEnd(bottom)]) bottom++;

	// The source rows the rewrite replaces.
	const sourceRows = text.split("\n");
	const sourceStart = (row: number) =>
		sourceRows.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0);
	const replaceFrom = sourceStart(top);
	const replaceTo = sourceStart(bottom) + sourceRows[bottom].length;

	const rows: string[] = [];
	let written = replaceFrom;
	let newStart = 0;
	let newEnd = 0;
	for (let row = top; row <= bottom; row++) {
		const a = rowStarts[row];
		const z = rowEnd(row);
		const result = writeVoices(plain.slice(a, z), marks.slice(a, z));
		const lead = targets[0];
		const tail = targets[targets.length - 1];
		if (lead >= a && lead < z) newStart = written + result.starts[lead - a];
		if (tail >= a && tail < z) newEnd = written + result.ends[tail - a];
		rows.push(result.out);
		written += result.out.length + 1;
	}

	const insert = rows.join("\n");
	const edit = { from: replaceFrom, to: replaceTo, insert };
	if (!caret) return { ...edit, anchor: newStart, head: newEnd };
	// The cursor stays beside the character it was beside.
	const beside = at[from];
	const row = rowOf(beside);
	const a = rowStarts[row];
	const z = rowEnd(row);
	const result = writeVoices(plain.slice(a, z), marks.slice(a, z));
	const offset = rows
		.slice(0, row - top)
		.reduce((sum, line) => sum + line.length + 1, replaceFrom);
	const inRow = beside - a;
	const cursor =
		offset + (inRow > 0 ? result.ends[inRow - 1] : (result.starts[0] ?? 0));
	return { ...edit, anchor: cursor, head: cursor };
}
