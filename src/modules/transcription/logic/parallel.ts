/*
 * The romanization and the translation follow the original: the same section
 * headers, and a row for every row of it. Rows are matched by their section
 * and their place inside it.
 */

import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import { splitHeader } from "$/modules/project/logic/genius-text";
import { parseHeader } from "./singers";
import { isTitleHeader } from "./title-header";
import type { Singer } from "./transcript-store";
import { lineVoice, readVoices, writeVoices } from "./voice-tags";

interface Section {
	/** The header without its singers, or "" before any header. */
	type: string;
	header?: string;
	/** The row of the header. */
	row?: number;
	/** Every row number under it. */
	all: number[];
	/** Those without the blank ones that end it. */
	body: number[];
}

const isHeader = (row: string) => !!getSectionHeader(row.trim());

function sections(
	rows: readonly string[],
	skip = 0,
	blankLead = false,
): Section[] {
	const result: Section[] = [{ type: "", all: [], body: [] }];
	for (let row = skip; row < rows.length; row++) {
		const text = rows[row].trim();
		if (isHeader(text) && !isTitleHeader(text)) {
			const plain = readVoices(text).plain.replace("：", ":");
			const type = (
				splitHeader(plain)?.type ?? plain.slice(1, -1)
			).toLowerCase();
			result.push({ type, header: text, row, all: [], body: [] });
		} else result[result.length - 1].all.push(row);
	}
	for (const section of result) {
		let end = section.all.length;
		while (end > 0 && !rows[section.all[end - 1]].trim()) end--;
		section.body = section.all.slice(0, end);
	}
	return result.filter(
		(section) =>
			section.header ||
			section.body.length ||
			(blankLead && section.all.length > 0),
	);
}

/**
 * The other text's sections, to match with the original's. Rows still blank
 * before any header count when the original has lines there too.
 */
const ownSections = (rows: readonly string[], wanted: readonly Section[]) =>
	sections(rows, 0, !!wanted[0] && !wanted[0].header);

/** Where the original's lyrics start, past its title header. */
function titleRows(rows: readonly string[]) {
	const first = rows.findIndex((row) => row.trim());
	if (first < 0 || !isTitleHeader(rows[first])) return 0;
	let next = first + 1;
	while (next < rows.length && !rows[next].trim()) next++;
	return next;
}

/**
 * Each section of `wanted` and the one of `others` that goes with it: same
 * types in order, and a renamed one keeps its place.
 */
function pair(wanted: Section[], others: Section[]): (Section | undefined)[] {
	return alignRows(
		others.map((section) => section.type),
		wanted.map((section) => section.type),
	).map((at) => (at === undefined ? undefined : others[at]));
}

/**
 * For each of `after`, the row of `before` it was. Rows pair up in order, an
 * equal pair counting double, so an edited row keeps its place and an added
 * one is new.
 */
function alignRows(before: readonly string[], after: readonly string[]) {
	const weight = (i: number, j: number) => (before[i] === after[j] ? 2 : 1);
	// The best score for what is left from each pair of places.
	const best = Array.from({ length: before.length + 1 }, () =>
		new Array<number>(after.length + 1).fill(0),
	);
	for (let i = before.length - 1; i >= 0; i--)
		for (let j = after.length - 1; j >= 0; j--)
			best[i][j] = Math.max(
				best[i + 1][j],
				best[i][j + 1],
				best[i + 1][j + 1] + weight(i, j),
			);
	const result = new Array<number | undefined>(after.length);
	for (let i = 0, j = 0; i < before.length && j < after.length; ) {
		if (best[i][j] === best[i + 1][j + 1] + weight(i, j)) result[j++] = i++;
		else if (best[i][j] === best[i + 1][j]) i++;
		else j++;
	}
	return result;
}

/** A header of the original as the other texts write it: romanized names. */
export function romanHeader(header: string, singers: readonly Singer[]) {
	const colon = header.search(/[:：]/);
	if (colon < 0) return header;
	let legend = header.slice(colon);
	for (const singer of [...singers].sort(
		(a, b) => b.name.length - a.name.length,
	))
		if (singer.roman) legend = legend.split(singer.name).join(singer.roman);
	return header.slice(0, colon) + legend;
}

/**
 * A written row follows its line to another voice, as long as it was
 * formatted the way the line was.
 */
function revoiced(row: string, was: string, now: string) {
	const from = lineVoice(was);
	const to = lineVoice(now);
	if (from === undefined || to === undefined || from === to) return row;
	if (lineVoice(row) !== from) return row;
	const { plain } = readVoices(row);
	return writeVoices(
		plain,
		Array.from(plain, () => to),
	).out;
}

/**
 * The other text brought up to date with the original. `base` is the original
 * it was last matched to, which tells an added row from an edited one. Rows
 * already written are kept, and ones whose line is gone end their section.
 */
export function syncParallel(
	original: string,
	current: string,
	base: string,
	singers: readonly Singer[] = [],
): string {
	const rows = original.split("\n");
	const wanted = sections(rows, titleRows(rows));
	// Nothing to follow: leave what was written alone.
	if (!wanted.length) return current;
	const mine = current.split("\n");
	const own = sections(mine);
	const old = base.split("\n");
	const before = sections(old, titleRows(old));
	const paired = pair(wanted, own);
	const previous = pair(wanted, before);

	const out: string[] = [];
	const lead = titleRows(mine);
	// A title header typed here stays.
	if (lead) out.push(...mine.slice(0, lead));
	wanted.forEach((section, index) => {
		const target = paired[index];
		const source = previous[index];
		if (section.header) {
			const next = romanHeader(section.header, singers);
			const edited =
				target?.header &&
				source?.header &&
				target.header !== source.header &&
				target.header !== romanHeader(source.header, singers);
			out.push(edited ? (target.header as string) : next);
		}
		const kept = target?.all ?? [];
		const now = section.body.map((row) => rows[row].trim());
		const from = source
			? alignRows(
					source.body.map((row) => old[row].trim()),
					now,
				)
			: now.map((_, i) => i);
		const used = new Set<number>();
		now.forEach((_, i) => {
			const at = from[i];
			if (at === undefined || at >= kept.length) {
				out.push("");
				return;
			}
			used.add(at);
			const was = source && old[source.body[at]];
			out.push(revoiced(mine[kept[at]], was ?? rows[section.body[i]], now[i]));
		});
		kept.forEach((row, at) => {
			if (!used.has(at) && mine[row].trim()) out.push(mine[row]);
		});
		for (let i = section.body.length; i < section.all.length; i++) out.push("");
	});

	// Sections the original no longer has, if something was written in them.
	for (const section of own) {
		if (paired.includes(section)) continue;
		if (!section.body.some((row) => mine[row].trim())) continue;
		if (out.length && out[out.length - 1].trim()) out.push("");
		if (section.header) out.push(section.header);
		out.push(...section.body.map((row) => mine[row]));
	}
	return out.join("\n");
}

/** For each row of the other text, the original line it stands for, or "". */
export function originalRows(current: string, original: string): string[] {
	const mine = current.split("\n");
	const rows = original.split("\n");
	const wanted = sections(rows, titleRows(rows));
	const own = ownSections(mine, wanted);
	const paired = pair(own, wanted);
	const result = mine.map(() => "");
	own.forEach((section, index) => {
		const source = paired[index];
		if (!source) return;
		section.all.forEach((row, at) => {
			if (at < source.body.length) result[row] = rows[source.body[at]].trim();
		});
	});
	return result;
}

/** A header as the other texts write it, with the original's names again. */
function plainHeader(header: string, singers: readonly Singer[]) {
	const colon = header.search(/[:：]/);
	if (colon < 0) return header;
	let legend = header.slice(colon);
	for (const singer of [...singers].sort(
		(a, b) => b.roman.length - a.roman.length,
	))
		if (singer.roman) legend = legend.split(singer.roman).join(singer.name);
	return header.slice(0, colon) + legend;
}

/**
 * Whether every singer a header names is one of the list, so a name still to
 * be matched to its romanization is not written into the original.
 */
function knownNames(header: string, singers: readonly Singer[]) {
	const names = singers.map((singer) => singer.name);
	const legend = parseHeader(header, names);
	return (
		!legend || (legend.valid && legend.names.every((n) => names.includes(n)))
	);
}

/**
 * The original with the section headers changed by hand in the other text taken
 * over, so the original and the third text follow. `entered` is the other text
 * as it was when it was opened: a header counts only if it differs from there.
 */
export function pullHeaders(
	original: string,
	current: string,
	entered: string,
	singers: readonly Singer[] = [],
): string {
	const rows = original.split("\n");
	const wanted = sections(rows, titleRows(rows));
	const own = sections(current.split("\n"));
	const before = sections(entered.split("\n")).filter(
		(section) => section.header,
	);
	const headed = own.filter((section) => section.header);
	// A header added or removed makes the sections hard to tell apart.
	if (headed.length !== before.length) return original;
	const paired = pair(wanted, own);
	let changed = false;
	headed.forEach((section, index) => {
		if (section.header === before[index].header) return;
		const at = paired.indexOf(section);
		const target = wanted[at];
		if (!target?.header || target.row === undefined || !section.header) return;
		const next = plainHeader(section.header, singers);
		if (next === target.header || !knownNames(next, singers)) return;
		rows[target.row] = next;
		changed = true;
	});
	return changed ? rows.join("\n") : original;
}

/**
 * The other text with the rows from `fromRow` to `toRow` made to sing as the
 * original's do, and the headers of those sections written as the original's,
 * romanized. Rows with no line in the original are left as they are.
 */
export function followOriginal(
	current: string,
	original: string,
	singers: readonly Singer[],
	fromRow: number,
	toRow: number,
): string {
	const rows = current.split("\n");
	const mapped = originalRowNumbers(current, original);
	const lines = original.split("\n");
	let headerAbove = -1;
	for (let row = fromRow; row >= 0; row--)
		if (isHeader(rows[row].trim()) && !isTitleHeader(rows[row].trim())) {
			headerAbove = row;
			break;
		}
	let changed = false;
	const set = (row: number, text: string) => {
		if (text === rows[row]) return;
		rows[row] = text;
		changed = true;
	};
	// The header of the section the range starts in, then each row in the range.
	for (const row of [headerAbove, ...range(fromRow, toRow)]) {
		const at = row >= 0 && row < rows.length ? mapped[row] : -1;
		if (at < 0 || !rows[row].trim()) continue;
		if (isHeader(rows[row].trim())) {
			if (!isTitleHeader(rows[row].trim()))
				set(row, romanHeader(lines[at], singers));
			continue;
		}
		const voice = lineVoice(lines[at]);
		if (voice === undefined) continue;
		const { plain } = readVoices(rows[row]);
		set(
			row,
			writeVoices(
				plain,
				Array.from(plain, () => voice),
			).out,
		);
	}
	return changed ? rows.join("\n") : current;
}

/** The first and last row of the section a row belongs to, headers included. */
export function sectionRows(text: string, row: number) {
	const found = sections(text.split("\n")).find(
		(section) => section.row === row || section.all.includes(row),
	);
	if (!found) return { from: row, to: row };
	const last = found.all[found.all.length - 1] ?? found.row ?? row;
	return { from: found.row ?? found.all[0] ?? row, to: last };
}

/**
 * For each row of the other text, the row of the original it stands for, or -1.
 * A section header stands for the original's header.
 */
export function originalRowNumbers(current: string, original: string) {
	const mine = current.split("\n");
	const rows = original.split("\n");
	const wanted = sections(rows, titleRows(rows));
	const own = ownSections(mine, wanted);
	const paired = pair(own, wanted);
	const result = mine.map(() => -1);
	own.forEach((section, index) => {
		const source = paired[index];
		if (!source) return;
		if (section.row !== undefined && source.row !== undefined)
			result[section.row] = source.row;
		section.all.forEach((row, at) => {
			if (at < source.body.length) result[row] = source.body[at];
		});
	});
	return result;
}

/** Where in the original the rows a selection of the other text covers lie. */
export function originalSelection(
	current: string,
	original: string,
	from: number,
	to: number,
): { from: number; to: number } | null {
	const mapped = originalRowNumbers(current, original);
	const rowOf = (offset: number) =>
		current.slice(0, offset).split("\n").length - 1;
	const rows = mapped
		.slice(rowOf(from), rowOf(to) + 1)
		.filter((row) => row >= 0);
	if (!rows.length) return null;
	const lines = original.split("\n");
	const start = (row: number) =>
		lines.slice(0, row).reduce((sum, line) => sum + line.length + 1, 0);
	const first = Math.min(...rows);
	const last = Math.max(...rows);
	return first === last
		? { from: start(first), to: start(first) }
		: { from: start(first), to: start(last) + lines[last].length };
}

const range = (from: number, to: number) =>
	Array.from({ length: Math.max(to - from + 1, 0) }, (_, i) => from + i);
