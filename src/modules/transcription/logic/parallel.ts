/*
 * The romanization and the translation follow the original: the same section
 * headers, and a row for every row of it. Rows are matched by their section
 * and their place inside it.
 */

import { getSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import { splitHeader } from "$/modules/project/logic/genius-text";
import { isTitleHeader } from "./title-header";
import type { Singer } from "./transcript-store";
import { lineVoice, readVoices, writeVoices } from "./voice-tags";

interface Section {
	/** The header without its singers, or "" before any header. */
	type: string;
	header?: string;
	/** Every row number under it. */
	all: number[];
	/** Those without the blank ones that end it. */
	body: number[];
}

const isHeader = (row: string) => !!getSectionHeader(row.trim());

function sections(rows: readonly string[], skip = 0): Section[] {
	const result: Section[] = [{ type: "", all: [], body: [] }];
	for (let row = skip; row < rows.length; row++) {
		const text = rows[row].trim();
		if (isHeader(text) && !isTitleHeader(text)) {
			const plain = readVoices(text).plain.replace("：", ":");
			const type = (
				splitHeader(plain)?.type ?? plain.slice(1, -1)
			).toLowerCase();
			result.push({ type, header: text, all: [], body: [] });
		} else result[result.length - 1].all.push(row);
	}
	for (const section of result) {
		let end = section.all.length;
		while (end > 0 && !rows[section.all[end - 1]].trim()) end--;
		section.body = section.all.slice(0, end);
	}
	return result.filter((section) => section.header || section.body.length);
}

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
	const own = sections(mine);
	const wanted = sections(rows, titleRows(rows));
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
