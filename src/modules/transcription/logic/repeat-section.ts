/*
 * A header typed again, with nothing under it yet, can take the lines of the
 * earlier section. Only offered: repeats often differ.
 */

import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import { splitHeader } from "$/modules/project/logic/genius-text";
import { isTitleHeader } from "./title-header";
import { readVoices } from "./voice-tags";

export interface RepeatOffer {
	/** The section's name as typed, like `Chorus`. */
	type: string;
	/** The rows to replace, 0-based, `end` excluded. */
	header: number;
	end: number;
	lines: string[];
}

const isHeader = (row: string) =>
	!!getSectionHeader(row.trim()) && !isTitleHeader(row.trim());

/** The header without its singers. */
function typeOf(header: string) {
	const plain = readVoices(header.trim()).plain.replace("：", ":");
	return splitHeader(plain)?.type ?? plain.slice(1, -1);
}

/**
 * What the cursor's row offers to repeat: it is on an empty section's header,
 * or on a blank row under it, and a section of the same name has lines.
 */
export function repeatOffer(
	rows: readonly string[],
	cursor: number,
): RepeatOffer | undefined {
	let header = cursor;
	while (header >= 0 && !rows[header]?.trim()) header--;
	if (header < 0 || !isHeader(rows[header])) return;
	let end = header + 1;
	while (end < rows.length && !rows[end].trim()) end++;
	// Something is written there already.
	if (end < rows.length && !getSectionHeader(rows[end].trim())) return;

	const type = typeOf(rows[header]);
	const key = type.toLowerCase();
	for (let earlier = header - 1; earlier >= 0; earlier--) {
		if (!isHeader(rows[earlier])) continue;
		if (typeOf(rows[earlier]).toLowerCase() !== key) continue;
		let last = earlier + 1;
		while (last < header && !isHeader(rows[last])) last++;
		const body = rows.slice(earlier + 1, last);
		while (body.length && !body[body.length - 1].trim()) body.pop();
		if (!body.length) continue;
		// A header typed with its own singers keeps them.
		const named = /[:：]/.test(rows[header]);
		return {
			type,
			header,
			end,
			lines: [
				named ? rows[header] : rows[earlier],
				...body,
				...(end < rows.length ? [""] : []),
			],
		};
	}
}
