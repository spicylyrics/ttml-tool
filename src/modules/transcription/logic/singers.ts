/*
 * Who sings each line, the way Genius writes it: the section header is the
 * legend (`[Verse 1: A, <i>B</i> & <b>A & B</b>]`) and the lines under it are
 * formatted to match. Nothing else records it, so whatever is typed by hand is
 * read the same way.
 */

import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import { splitHeader } from "$/modules/project/logic/genius-text";
import { isTitleHeader } from "./title-header";
import type { Singer } from "./transcript-store";
import { BOLD, ITALIC, readVoices, writeVoices } from "./voice-tags";

/** Plain, italic, bold and both: the only ways to tell voices apart. */
const STYLES = [0, ITALIC, BOLD, ITALIC | BOLD];
export const MAX_VOICES = STYLES.length;

/** Which of a singer's two names a text uses. */
export type NameKind = "name" | "roman";

export const singerName = (singer: Singer, kind: NameKind) =>
	(kind === "roman" && singer.roman) || singer.name;

/** The names a legend entry holds, known ones kept whole even with a `&`. */
function namesIn(text: string, known: readonly string[]): string[] {
	const found: [number, string][] = [];
	let rest = text;
	for (const name of [...known].sort((a, b) => b.length - a.length)) {
		const at = rest.indexOf(name);
		if (!name || at < 0) continue;
		found.push([at, name]);
		rest =
			rest.slice(0, at) +
			" ".repeat(name.length) +
			rest.slice(at + name.length);
	}
	for (const match of rest.matchAll(/[^,&、]+/g)) {
		const name = match[0].trim();
		if (name) found.push([match.index, name]);
	}
	return found.sort((a, b) => a[0] - b[0]).map(([, name]) => name);
}

/** The header's names by the formatting they are written in. */
export function readLegend(
	header: string,
	known: readonly string[] = [],
): Map<number, string[]> {
	const legend = new Map<number, string[]>();
	const { plain, marks } = readVoices(header.trim());
	const colon = plain.search(/[:：]/);
	if (colon < 0 || !plain.endsWith("]")) return legend;
	const end = plain.length - 1;
	for (const style of STYLES) {
		// Other styles are blanked, so names on both sides stay apart.
		let text = "";
		for (let index = colon + 1; index < end; index++)
			text += marks[index] === style ? plain[index] : ",";
		const names = namesIn(text, known);
		if (names.length) legend.set(style, names);
	}
	return legend;
}

const tagged = (text: string, style: number) =>
	writeVoices(
		text,
		Array.from(text, () => style),
	).out;

function writeHeader(header: string, groups: readonly [string[], number][]) {
	const source = header.trim();
	const type =
		splitHeader(source.replace("：", ":"))?.type ?? source.slice(1, -1);
	const entries = groups
		.filter(([names]) => names.length)
		.map(([names, style]) => tagged(names.join(" & "), style));
	const last = entries.pop();
	const legend = last
		? entries.length
			? `${entries.join(", ")} & ${last}`
			: last
		: "";
	return legend ? `[${type}: ${legend}]` : `[${type}]`;
}

export interface SingerEdit {
	text: string;
	anchor: number;
	head: number;
	/** A section had more voices than Genius can show, and lost its names. */
	tooMany: boolean;
}

/**
 * Gives the selection, or the cursor's row without one, to a singer, or adds
 * them to it (`add`), then formats each section it touches again. A string
 * says why nothing was done.
 */
export function assignSinger(
	text: string,
	from: number,
	to: number,
	singer: Singer,
	{
		add = false,
		singers = [singer],
		kind = "name",
	}: { add?: boolean; singers?: readonly Singer[]; kind?: NameKind } = {},
): SingerEdit | "noHeader" | "nothing" {
	const { plain, marks, at } = readVoices(text);
	const source = text.split("\n");
	const rows = plain.split("\n");
	const starts: number[] = [];
	let offset = 0;
	for (const row of rows) {
		starts.push(offset);
		offset += row.length + 1;
	}
	const rowOf = (position: number) => {
		let row = 0;
		while (starts[row + 1] <= position) row++;
		return row;
	};
	const isHeader = rows.map((row) => !!getSectionHeader(row.trim()));

	// The singer's name in this text, whichever of their two it is.
	const current = singerName(singer, kind);
	const known = singers.flatMap((s) => [s.name, s.roman]).filter(Boolean);
	const ownName = (name: string) => {
		const match = singers.find((s) => s.name === name || s.roman === name);
		return match ? singerName(match, kind) : name;
	};

	let start = at[from];
	let end = at[to];
	if (from === to) {
		const row = rowOf(start);
		start = starts[row];
		end = start + rows[row].length;
	}
	const chosen = new Set<number>();
	for (let index = start; index < end; index++)
		if (!/\s/.test(plain[index]) && !isHeader[rowOf(index)]) chosen.add(index);
	if (!chosen.size) return "nothing";

	const sections = new Set<number>();
	for (const index of chosen) {
		let row = rowOf(index);
		while (row >= 0 && !isHeader[row]) row--;
		// The title header names the song, so it takes no singers.
		if (row < 0 || isTitleHeader(rows[row])) return "noHeader";
		sections.add(row);
	}

	// Names sung together follow the song's list; others keep their place after.
	const listed = singers.map((s) => singerName(s, kind));
	const byList = (a: string, b: string) =>
		(listed.indexOf(a) + 1 || listed.length + 1) -
		(listed.indexOf(b) + 1 || listed.length + 1);

	const out = [...source];
	const newMarks = [...marks];
	let tooMany = false;
	for (const header of sections) {
		let last = header;
		while (last + 1 < rows.length && !isHeader[last + 1]) last++;
		const legend = readLegend(source[header], known);
		const body: number[] = [];
		for (let row = header + 1; row <= last; row++)
			for (let i = 0; i < rows[row].length; i++)
				if (!/\s/.test(rows[row][i])) body.push(starts[row] + i);

		// Who sings each character now. Unnamed voices stay apart by their look.
		const groups = new Map<string, string[]>();
		const keys = body.map((index) => {
			let names = (legend.get(marks[index]) ?? []).map(ownName);
			if (chosen.has(index))
				names = add
					? [...new Set([...names, current])].sort(byList)
					: [current];
			const key = names.length
				? [...names].sort().join(" & ")
				: `\0${marks[index]}`;
			if (!groups.has(key)) groups.set(key, names);
			return key;
		});
		// Plain lines nobody has named hold the plain style only when they come
		// first. Later on they read as whoever is plain, so they aren't a voice.
		const order = [...groups.keys()].filter(
			(key, i) => i === 0 || key !== "\x000",
		);
		const many = order.length > MAX_VOICES;
		tooMany ||= many;

		const style = new Map(order.map((key, i) => [key, many ? 0 : STYLES[i]]));
		body.forEach((index, i) => {
			newMarks[index] = style.get(keys[i]) ?? 0;
		});
		for (let row = header + 1; row <= last; row++) {
			const a = starts[row];
			// A space inside one voice's run is formatted with it.
			for (let i = 0; i < rows[row].length; i++) {
				if (!/\s/.test(rows[row][i])) continue;
				let before = i - 1;
				while (before >= 0 && /\s/.test(rows[row][before])) before--;
				let after = i + 1;
				while (after < rows[row].length && /\s/.test(rows[row][after])) after++;
				const same =
					before >= 0 &&
					after < rows[row].length &&
					newMarks[a + before] === newMarks[a + after];
				newMarks[a + i] = same ? newMarks[a + before] : 0;
			}
			out[row] = writeVoices(
				rows[row],
				newMarks.slice(a, a + rows[row].length),
			).out;
		}
		out[header] = writeHeader(
			source[header],
			many
				? []
				: order.map((key) => [groups.get(key) ?? [], style.get(key) ?? 0]),
		);
	}

	// The selection stays on the same characters.
	const place = (position: number, side: "start" | "end") => {
		const row = rowOf(position);
		const column = position - starts[row];
		const before = out
			.slice(0, row)
			.reduce((n, line) => n + line.length + 1, 0);
		if (isHeader[row]) return before + Math.min(column, out[row].length);
		const written = writeVoices(
			rows[row],
			newMarks.slice(starts[row], starts[row] + rows[row].length),
		);
		if (side === "start")
			return (
				before +
				(written.starts[column] ?? written.ends[written.ends.length - 1] ?? 0)
			);
		return (
			before +
			(column > 0 ? written.ends[column - 1] : (written.starts[0] ?? 0))
		);
	};
	const caret = from === to;
	const anchor = place(at[from], caret ? "end" : "start");
	return {
		text: out.join("\n"),
		anchor,
		head: caret ? anchor : place(at[to], "end"),
		tooMany,
	};
}
