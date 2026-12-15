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

const SEPARATOR = /[,&、，＆]/;

/**
 * Whether a name is only other known names joined together (`A & B` beside
 * `A` and `B`). That is a group that sings together, not a singer, and kept as
 * one name it would stop the header from being read.
 */
export function isCombo(name: string, known: readonly string[]): boolean {
	const parts = name
		.split(/\s*[,&、，＆]\s*/)
		.map((part) => part.trim())
		.filter(Boolean);
	return (
		parts.length > 1 &&
		parts.every((part) => part !== name && known.includes(part))
	);
}

interface NameSpan {
	name: string;
	start: number;
	end: number;
}

/** The names in `plain[from, to)`, known ones kept whole even with a `&`. */
function nameSpans(
	plain: string,
	from: number,
	to: number,
	known: readonly string[],
): NameSpan[] {
	const spans: NameSpan[] = [];
	const covered = new Array<boolean>(to).fill(false);
	const edge = (index: number) =>
		index < from || index >= to || /[\s,&、，＆]/.test(plain[index]);
	for (const name of [...known].sort((a, b) => b.length - a.length)) {
		if (!name) continue;
		for (
			let at = plain.indexOf(name, from);
			at >= 0 && at + name.length <= to;
			at = plain.indexOf(name, at + name.length)
		) {
			const end = at + name.length;
			if (!edge(at - 1) || !edge(end)) continue;
			if (covered.slice(at, end).some(Boolean)) continue;
			covered.fill(true, at, end);
			spans.push({ name, start: at, end });
		}
	}
	let start = -1;
	const close = (end: number) => {
		if (start < 0) return;
		let a = start;
		let b = end;
		while (a < b && /\s/.test(plain[a])) a++;
		while (b > a && /\s/.test(plain[b - 1])) b--;
		if (b > a) spans.push({ name: plain.slice(a, b), start: a, end: b });
		start = -1;
	};
	for (let index = from; index < to; index++) {
		if (covered[index] || SEPARATOR.test(plain[index])) close(index);
		else if (start < 0) start = index;
	}
	close(to);
	return spans.sort((a, b) => a.start - b.start);
}

export interface HeaderVoice {
	/** Plain, italic, bold or both, as in `STYLES`. */
	style: number;
	names: string[];
	/** Where the names sit in the header's own text, for colouring. */
	spans: NameSpan[];
}

export interface HeaderLegend {
	/** `Verse 1`, the part before the colon. */
	type: string;
	voices: HeaderVoice[];
	/** Every name the legend holds, in order, even in one that isn't `valid`. */
	names: string[];
	/**
	 * Whether the header says who sings which line: each look is used for one
	 * group of names at most, and no name is only half in a look.
	 */
	valid: boolean;
}

/**
 * A header's legend as groups of names, each in one look, the way Genius
 * writes it: singers are separated by their formatting, commas and an `&`
 * before the last one, and names in the same look joined with `&` are sung
 * together. So an `&` between names in different looks is only the list's last
 * separator, and in the same look it makes a group. A look holds one group at
 * most. Null for a header with no names in it. A header that breaks this (the
 * same look twice, a name half in one look) comes back `valid: false`, and
 * nothing should rewrite it.
 */
export function parseHeader(
	header: string,
	known: readonly string[] = [],
): HeaderLegend | null {
	const { plain, marks } = readVoices(header.trim());
	const colon = plain.search(/[:：]/);
	if (colon < 0 || !plain.endsWith("]")) return null;
	const spans = nameSpans(
		plain,
		colon + 1,
		plain.length - 1,
		known.filter((name) => !isCombo(name, known)),
	);
	if (!spans.length) return null;
	const type = plain.slice(1, colon).trim();
	const look = (span: NameSpan) => {
		const seen = new Set<number>();
		for (let index = span.start; index < span.end; index++)
			if (!/\s/.test(plain[index])) seen.add(marks[index]);
		return seen.size === 1 ? [...seen][0] : undefined;
	};
	let valid = true;
	const voices: HeaderVoice[] = [];
	let previous: NameSpan | undefined;
	for (const span of spans) {
		const style = look(span);
		if (style === undefined) {
			valid = false;
			continue;
		}
		const last = voices[voices.length - 1];
		const between = previous ? plain.slice(previous.end, span.start) : "";
		const together =
			last?.style === style &&
			/^\s*[&＆]\s*$/.test(between) &&
			// A `&` inside a look's tag carries that look.
			[...between].every(
				(char, index) =>
					/\s/.test(char) || marks[(previous?.end ?? 0) + index] === style,
			);
		if (last && together) {
			last.names.push(span.name);
			last.spans.push(span);
		} else {
			voices.push({ style, names: [span.name], spans: [span] });
		}
		previous = span;
	}
	const styles = voices.map((voice) => voice.style);
	if (new Set(styles).size !== styles.length || voices.length > MAX_VOICES)
		valid = false;
	for (const voice of voices)
		if (new Set(voice.names).size !== voice.names.length) valid = false;
	voices.sort((a, b) => a.style - b.style);
	return { type, voices, names: spans.map((span) => span.name), valid };
}

/** The header's names by the formatting they are written in. */
export function readLegend(
	header: string,
	known: readonly string[] = [],
): Map<number, string[]> {
	const legend = new Map<number, string[]>();
	for (const voice of parseHeader(header, known)?.voices ?? [])
		legend.set(voice.style, [
			...(legend.get(voice.style) ?? []),
			...voice.names,
		]);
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
	const kept = groups.filter(([names]) => names.length);
	const entries = kept.map(([names, style]) =>
		tagged(names.join(" & "), style),
	);
	// Genius: commas between singers, with `&` before the last one; once a
	// group sings together its `&` is taken, so only commas are left.
	const together = kept.some(([names]) => names.length > 1);
	const last = together ? undefined : entries.pop();
	const legend = last
		? entries.length
			? `${entries.join(", ")} & ${last}`
			: last
		: entries.join(", ");
	return legend ? `[${type}: ${legend}]` : `[${type}]`;
}

export interface SingerEdit {
	text: string;
	anchor: number;
	head: number;
	/** A section had more voices than Genius can show, and lost its names. */
	tooMany: boolean;
}

interface Layout {
	source: string[];
	rows: string[];
	plain: string;
	marks: number[];
	at: number[];
	starts: number[];
	isHeader: boolean[];
	rowOf: (position: number) => number;
}

function layout(text: string): Layout {
	const { plain, marks, at } = readVoices(text);
	const rows = plain.split("\n");
	const starts: number[] = [];
	let offset = 0;
	for (const row of rows) {
		starts.push(offset);
		offset += row.length + 1;
	}
	return {
		source: text.split("\n"),
		rows,
		plain,
		marks,
		at,
		starts,
		isHeader: rows.map((row) => !!getSectionHeader(row.trim())),
		rowOf: (position) => {
			let row = 0;
			while (starts[row + 1] <= position) row++;
			return row;
		},
	};
}

/** The header row a row belongs to, or -1 before any and for the title header. */
function headerOf(layout: Layout, row: number) {
	while (row >= 0 && !layout.isHeader[row]) row--;
	return row < 0 || isTitleHeader(layout.rows[row]) ? -1 : row;
}

interface Context {
	/** Every name known, so names with a `&` or `,` in them stay whole. */
	known: string[];
	/** A name as this text writes it, whichever of the singer's two it is. */
	ownName: (name: string) => string;
	byList: (a: string, b: string) => number;
}

function contextFor(
	singers: readonly Singer[],
	kind: NameKind,
	extra: readonly Singer[] = [],
): Context {
	const all = [...singers, ...extra];
	const listed = singers.map((s) => singerName(s, kind));
	return {
		known: all.flatMap((s) => [s.name, s.roman]).filter(Boolean),
		ownName: (name) => {
			const match = all.find((s) => s.name === name || s.roman === name);
			return match ? singerName(match, kind) : name;
		},
		// Names sung together follow the song's list; others keep their place after.
		byList: (a, b) =>
			(listed.indexOf(a) + 1 || listed.length + 1) -
			(listed.indexOf(b) + 1 || listed.length + 1),
	};
}

interface Section {
	/** Whether somebody is named for the plain voice. */
	plainOwned: boolean;
}

/**
 * Names whoever sings each letter again, then writes the section's header and
 * formatting to match. A voice keeps the look it had, so adding someone never
 * restyles the others, and the plain voice always belongs to somebody.
 */
function rewrite(
	layout: Layout,
	sections: Iterable<number>,
	context: Context,
	edit: (index: number, names: string[], section: Section) => string[],
	plainName?: string,
) {
	const { source, rows, starts, marks, isHeader } = layout;
	const out = [...source];
	const newMarks = [...marks];
	let tooMany = false;
	for (const header of sections) {
		let last = header;
		while (last + 1 < rows.length && !isHeader[last + 1]) last++;
		const legend = new Map(
			[...readLegend(source[header], context.known)].map(([style, names]) => [
				style,
				names.map(context.ownName),
			]),
		);
		const section = { plainOwned: !!legend.get(0)?.length };
		const body: number[] = [];
		for (let row = header + 1; row <= last; row++)
			for (let i = 0; i < rows[row].length; i++)
				if (!/\s/.test(rows[row][i])) body.push(starts[row] + i);

		// Who sings each letter now. Unnamed voices stay apart by their look.
		const groups = new Map<
			string,
			{ names: string[]; style: number | undefined }
		>();
		const keys = body.map((index) => {
			const names = edit(index, legend.get(marks[index]) ?? [], section)
				.slice()
				.sort(context.byList);
			const key = names.length
				? [...names].sort().join(" & ")
				: `\0${marks[index]}`;
			if (!groups.has(key)) {
				const style = names.length
					? [...legend].find(
							([, own]) => [...own].sort().join(" & ") === key,
						)?.[0]
					: marks[index];
				groups.set(key, { names, style });
			}
			return key;
		});

		const order = [...groups.keys()];
		const many = order.length > MAX_VOICES;
		tooMany ||= many;
		const style = new Map<string, number>();
		if (!many) {
			const wanted = plainName && groups.get(plainName);
			if (wanted) {
				const holder = order.find((key) => groups.get(key)?.style === 0);
				const old = wanted.style;
				if (holder && holder !== plainName)
					// Trade places: the old plain voice takes the look this one had.
					(groups.get(holder) as { style?: number }).style = old;
				wanted.style = 0;
			}
			const taken = new Set<number>();
			for (const key of order) {
				const own = groups.get(key)?.style;
				if (own !== undefined && !taken.has(own)) {
					style.set(key, own);
					taken.add(own);
				}
			}
			for (const key of order) {
				if (style.has(key)) continue;
				const free = STYLES.find((s) => !taken.has(s)) ?? 0;
				style.set(key, free);
				taken.add(free);
			}
			// Genius names the plain voice, so something has to be plain.
			if (order.length && !taken.has(0)) {
				const lowest = order.reduce((a, b) =>
					(style.get(a) ?? 0) <= (style.get(b) ?? 0) ? a : b,
				);
				style.set(lowest, 0);
			}
		}
		body.forEach((index, i) => {
			newMarks[index] = many ? 0 : (style.get(keys[i]) ?? 0);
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
				: order
						.map((key): [string[], number] => [
							groups.get(key)?.names ?? [],
							style.get(key) ?? 0,
						])
						.sort((a, b) => a[1] - b[1]),
		);
	}
	return { out, newMarks, tooMany };
}

/** The position in the written text that stands where `position` was. */
function place(
	layout: Layout,
	done: { out: string[]; newMarks: number[] },
	position: number,
	side: "start" | "end",
) {
	const { rows, starts, isHeader, rowOf } = layout;
	const row = rowOf(position);
	const column = position - starts[row];
	const before = done.out
		.slice(0, row)
		.reduce((n, line) => n + line.length + 1, 0);
	if (isHeader[row]) return before + Math.min(column, done.out[row].length);
	const written = writeVoices(
		rows[row],
		done.newMarks.slice(starts[row], starts[row] + rows[row].length),
	);
	if (side === "start")
		return (
			before +
			(written.starts[column] ?? written.ends[written.ends.length - 1] ?? 0)
		);
	return (
		before + (column > 0 ? written.ends[column - 1] : (written.starts[0] ?? 0))
	);
}

/**
 * Gives the selection, or the cursor's row without one, to a singer, or adds
 * them to it (`add`), then formats each section it touches again. A selection
 * over more than one row takes every row whole. Lines nobody has been given
 * belong to the first singer a section gets, who is the plain voice. A string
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
): SingerEdit | "noHeader" | "badHeader" | "nothing" {
	const L = layout(text);
	const context = contextFor(singers, kind);
	const current = singerName(singer, kind);

	let start = L.at[from];
	let end = L.at[to];
	const first = L.rowOf(start);
	if (from === to || L.rowOf(end) !== first) {
		// A cursor, or a selection over rows, takes the whole of each row.
		start = L.starts[first];
		const lastRow = from === to ? first : L.rowOf(Math.max(start, end - 1));
		end = L.starts[lastRow] + L.rows[lastRow].length;
	}
	const chosen = new Set<number>();
	for (let index = start; index < end; index++)
		if (!/\s/.test(L.plain[index]) && !L.isHeader[L.rowOf(index)])
			chosen.add(index);
	if (!chosen.size) return "nothing";

	const sections = new Set<number>();
	for (const index of chosen) {
		const header = headerOf(L, L.rowOf(index));
		// The title header names the song, so it takes no singers.
		if (header < 0) return "noHeader";
		sections.add(header);
	}
	// A header that doesn't follow the rules is never rebuilt from a guess.
	for (const header of sections)
		if (parseHeader(L.source[header], context.known)?.valid === false)
			return "badHeader";

	const done = rewrite(L, sections, context, (index, names, section) => {
		if (chosen.has(index))
			return add ? [...new Set([...names, current])] : [current];
		// Lines nobody has been given are the first singer's, the plain voice.
		if (!names.length && !section.plainOwned && L.marks[index] === 0)
			return [current];
		return names;
	});

	const caret = from === to;
	const anchor = place(L, done, L.at[from], caret ? "end" : "start");
	return {
		text: done.out.join("\n"),
		anchor,
		head: caret ? anchor : place(L, done, L.at[to], "end"),
		tooMany: done.tooMany,
	};
}

/** The voices a section names, plain first, as the header writes them. */
export interface Voice {
	style: number;
	names: string[];
}

export function sectionVoices(
	text: string,
	position: number,
	singers: readonly Singer[] = [],
): Voice[] {
	const L = layout(text);
	const header = headerOf(L, L.rowOf(L.at[Math.min(position, text.length)]));
	if (header < 0) return [];
	const legend = parseHeader(
		L.source[header],
		contextFor(singers, "name").known,
	);
	if (!legend?.valid) return [];
	return legend.voices.map(({ style, names }) => ({ style, names }));
}

/**
 * Makes one named singer the plain voice of the section the position is in.
 * The one who was plain takes the look they had.
 */
export function makePlain(
	text: string,
	position: number,
	name: string,
	{
		singers = [],
		kind = "name",
	}: { singers?: readonly Singer[]; kind?: NameKind } = {},
): SingerEdit | "badHeader" | undefined {
	const L = layout(text);
	const header = headerOf(L, L.rowOf(L.at[Math.min(position, text.length)]));
	if (header < 0) return;
	const context = contextFor(singers, kind);
	if (parseHeader(L.source[header], context.known)?.valid === false)
		return "badHeader";
	const done = rewrite(
		L,
		[header],
		context,
		(_index, names) => names,
		context.ownName(name),
	);
	const anchor = place(L, done, L.at[Math.min(position, text.length)], "end");
	return { text: done.out.join("\n"), anchor, head: anchor, tooMany: false };
}

/**
 * Gives the lines to several singers who sing them together: the first takes
 * them, the rest are added to whoever has them.
 */
export function assignTogether(
	text: string,
	from: number,
	to: number,
	together: readonly Singer[],
	options: { singers?: readonly Singer[]; kind?: NameKind } = {},
): SingerEdit | "noHeader" | "badHeader" | "nothing" {
	let edit: SingerEdit = { text, anchor: from, head: to, tooMany: false };
	for (const [index, singer] of together.entries()) {
		const result = assignSinger(edit.text, edit.anchor, edit.head, singer, {
			...options,
			add: index > 0,
		});
		if (typeof result === "string") return result;
		edit = { ...result, tooMany: edit.tooMany || result.tooMany };
	}
	return edit.text === text ? "nothing" : edit;
}

/** The legend of each section header of a text, in order; null where it has none. */
function sectionLegends(text: string, known: readonly string[]) {
	const legends: (HeaderLegend | null)[] = [];
	for (const row of text.split("\n")) {
		const header = row.trim();
		if (!getSectionHeader(header) || isTitleHeader(header)) continue;
		legends.push(parseHeader(header, known));
	}
	return legends;
}

/**
 * The singers a text already names in its headers, in the order they first
 * appear (the plain voice of a section first). A header that can't be read
 * for who sings which line still names its singers. The other texts give each
 * one their romanized name, matched by section and look.
 */
export function discoverSingers(
	original: string,
	others: readonly string[] = [],
	known: readonly string[] = [],
): Singer[] {
	const found: Singer[] = [];
	const base = sectionLegends(original, known);
	for (const legend of base) {
		if (!legend) continue;
		const names = legend.valid
			? legend.voices.flatMap((voice) => voice.names)
			: legend.names;
		for (const name of names)
			if (!found.some((singer) => singer.name === name))
				found.push({ name, roman: "" });
	}
	for (const other of others) {
		sectionLegends(other, known).forEach((legend, index) => {
			const mine = base[index];
			if (!mine?.valid || !legend?.valid) return;
			for (const voice of mine.voices) {
				const own = legend.voices.find(({ style }) => style === voice.style);
				if (own?.names.length !== voice.names.length) continue;
				voice.names.forEach((name, at) => {
					const singer = found.find((item) => item.name === name);
					if (singer && !singer.roman && own.names[at] !== name)
						singer.roman = own.names[at];
				});
			}
		});
	}
	return found;
}

/**
 * The groups of singers a text has sing together, once each, in the order
 * they come. Only headers that can be read count.
 */
export function unisonGroups(
	text: string,
	known: readonly string[] = [],
): string[][] {
	const groups: string[][] = [];
	for (const legend of sectionLegends(text, known))
		for (const voice of legend?.valid ? legend.voices : [])
			if (
				voice.names.length > 1 &&
				!groups.some((group) => group.join("\n") === voice.names.join("\n"))
			)
				groups.push(voice.names);
	return groups;
}
