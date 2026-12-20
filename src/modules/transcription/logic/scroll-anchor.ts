/*
 * Where a text is scrolled to, in a way another text can follow: the section
 * the top line is in, and how far down that section it is. The three texts
 * share their section headers, so the same place is found in each, even where
 * a translation has more or fewer lines than the original.
 */
import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import { isTitleHeader } from "./title-header";

export interface ScrollAnchor {
	/** Which section header, counting from 0; -1 for lines above the first. */
	section: number;
	/** Rows below that header (or below the top of the text). */
	offset: number;
	/** The row itself, for a text that has fewer sections. */
	row: number;
}

/** The rows that start a section; the song's title row is not one. */
const headerRows = (rows: readonly string[]) =>
	rows.flatMap((row, index) =>
		getSectionHeader(row.trim()) && !isTitleHeader(row) ? [index] : [],
	);

/** The anchor of a row (0-based) of `text`. */
export function anchorOf(text: string, row: number): ScrollAnchor {
	const heads = headerRows(text.split("\n"));
	let section = -1;
	for (const [index, head] of heads.entries()) {
		if (head > row) break;
		section = index;
	}
	return {
		section,
		offset: row - (section < 0 ? 0 : heads[section]),
		row,
	};
}

/**
 * The row of `text` at an anchor: the same distance into the same section,
 * never past where that section ends.
 */
export function rowAt(text: string, anchor: ScrollAnchor): number {
	const rows = text.split("\n");
	const last = Math.max(0, rows.length - 1);
	const heads = headerRows(rows);
	if (anchor.section >= heads.length) return Math.min(anchor.row, last);
	const start = anchor.section < 0 ? 0 : heads[anchor.section];
	const end = heads[anchor.section + 1] ?? rows.length;
	return Math.min(start + anchor.offset, Math.max(start, end - 1), last);
}
