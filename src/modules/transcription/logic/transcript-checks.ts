/*
 * The Genius rules as a list of problems in the typed text, each with a fix
 * that rewrites one row. Nothing here merges, splits or reorders rows.
 */
import { parseMarkup } from "$/components/LyricMarkupEditor/markup";
import { PLAIN_TEXT_MARKUP } from "$/components/LyricMarkupEditor/plain-text-format";
import { normalizeSectionHeader } from "$/modules/lyric-editor/utils/section-system";
import {
	capitalizeAdLibs,
	capitalizeStart,
	geniusHeader,
	singleExclamation,
	splitHeader,
	straightQuotes,
} from "$/modules/project/logic/genius-text";
import { changedRanges, type Span } from "./diff-span";
import { stripLineEnd } from "./line-end";
import { parseHeader } from "./singers";
import {
	isTitleHeader,
	type TitleSong,
	titleHeader,
	titleLanguage,
} from "./title-header";

export type ProblemKind =
	/** Lyrics that aren't in English, without their title header. */
	| "noTitle"
	/** A row starts with a lowercase letter. */
	| "lineStart"
	/** An ad-lib in parentheses does. */
	| "adLib"
	| "curlyQuotes"
	| "exclamations"
	/** A comma, period or ellipsis closes the line. */
	| "lineEnd"
	/** `[Hook]`, which Genius writes as `[Chorus]`. */
	| "hook"
	/** A number on a section that isn't a verse. */
	| "headerNumber"
	/** A number on the only verse. */
	| "onlyVerseNumber"
	/** Singers in a header that Genius's format can't read; has no fix. */
	| "singerHeader"
	/** A stray tab, usually from pasting. */
	| "tab";

export interface TranscriptProblem {
	kind: ProblemKind;
	/** 0-based row of the text; the editor numbers every row from 1. */
	row: number;
	/**
	 * The row as it is, and as its fix leaves it. Empty when there is no fix;
	 * for `noTitle` it is the header the fix adds above the text.
	 */
	text: string;
	fixed: string;
	/** Where in the row the problem is, as offsets, for underlining it. */
	spans: Span[];
}

/** The singers of a header, after its colon: the part Genius can't read. */
function singersSpan(row: string): Span[] {
	const colon = row.search(/[:：]/);
	const close = row.lastIndexOf("]");
	return colon >= 0 && close > colon + 1 ? [[colon + 1, close]] : [];
}

/** The text that is wrong in a row, from what its fix would change. */
function spansOf(problem: Omit<TranscriptProblem, "spans">): Span[] {
	if (problem.kind === "singerHeader") return singersSpan(problem.text);
	if (problem.kind === "noTitle")
		return problem.text.trim() ? [[0, problem.text.length]] : [];
	const ranges = changedRanges(problem.text, problem.fixed);
	// A stray comma is too small to see under a dotted line, so a problem that is
	// only a character or two marks the whole row.
	if (ranges.length && ranges.every(([from, to]) => to - from <= TINY)) {
		const start = problem.text.length - problem.text.trimStart().length;
		return [[start, problem.text.trimEnd().length]];
	}
	return ranges;
}

/** At most this many characters is too small to underline on its own. */
const TINY = 2;

const HEADER_NUMBER = /\s+(\d+|[IVX]+)$/;

const lyricFixes: [ProblemKind, (row: string) => string][] = [
	// An ad-lib that opens its row is reported once, as an ad-lib.
	[
		"lineStart",
		(row) =>
			capitalizeStart(capitalizeAdLibs(row)) === capitalizeAdLibs(row)
				? row
				: capitalizeStart(row),
	],
	["adLib", capitalizeAdLibs],
	["curlyQuotes", straightQuotes],
	["exclamations", singleExclamation],
	["lineEnd", stripLineEnd],
	[
		"tab",
		(row) => (row.includes("\t") ? row.replace(/\s*\t\s*/g, " ").trim() : row),
	],
];

/** How many different verses there are; a repeated one counts once. */
function verseCount(rows: string[], headers: ReadonlySet<number>) {
	const verses = new Set<string>();
	for (const start of headers) {
		const header = rows[start].trim();
		if (normalizeSectionHeader(header)?.category !== "verse") continue;
		const body: string[] = [];
		for (let row = start + 1; row < rows.length && !headers.has(row); row++)
			if (rows[row].trim()) body.push(rows[row].trim());
		// A verse with nothing under it yet is told apart by its header.
		verses.add(body.join("\n") || header);
	}
	return verses.size;
}

function headerProblem(
	header: string,
	onlyVerse: boolean,
): { kind: ProblemKind; fixed: string } | undefined {
	const parts = splitHeader(header);
	const category = normalizeSectionHeader(header)?.category;
	if (!parts || !category) return;
	if (/^hook\b/i.test(parts.type))
		return { kind: "hook", fixed: geniusHeader(header, false) };
	if (!HEADER_NUMBER.test(parts.type)) return;
	const kind = category === "verse" ? "onlyVerseNumber" : "headerNumber";
	if (kind === "onlyVerseNumber" && !onlyVerse) return;
	const fixed = geniusHeader(header, onlyVerse);
	return fixed === header ? undefined : { kind, fixed };
}

/**
 * `song` is what the title header is written from. Only the original has one,
 * so `title` is off for the other texts.
 */
export function findProblems(
	text: string,
	song?: TitleSong,
	{
		title = true,
		known = [],
	}: { title?: boolean; known?: readonly string[] } = {},
): TranscriptProblem[] {
	const rows = text.split("\n");
	const parsed = parseMarkup(text, PLAIN_TEXT_MARKUP);
	const headers = new Set(
		parsed.flatMap((line, row) => (line.kind === "section" ? [row] : [])),
	);
	const onlyVerse = verseCount(rows, headers) === 1;
	const problems: Omit<TranscriptProblem, "spans">[] = [];

	rows.forEach((row, index) => {
		if (!row.trim()) return;
		if (headers.has(index)) {
			const header = row.trim();
			const quoted = straightQuotes(header);
			// The title header names a song, which may well end in a number.
			const found = isTitleHeader(header)
				? undefined
				: headerProblem(header, onlyVerse);
			if (found)
				problems.push({
					kind: found.kind,
					row: index,
					text: row,
					fixed: row.replace(header, () => found.fixed),
				});
			// Singers that break Genius's format are only reported: guessing which
			// name sings in which look would mangle the header.
			if (!isTitleHeader(header) && parseHeader(header, known)?.valid === false)
				problems.push({
					kind: "singerHeader",
					row: index,
					text: row,
					fixed: "",
				});
			if (quoted !== header)
				problems.push({
					kind: "curlyQuotes",
					row: index,
					text: row,
					fixed: straightQuotes(row),
				});
			return;
		}
		for (const [kind, fix] of lyricFixes) {
			const fixed = fix(row);
			if (fixed !== row) problems.push({ kind, row: index, text: row, fixed });
		}
	});

	const first = rows.find((row) => row.trim()) ?? "";
	const language =
		title &&
		!isTitleHeader(first) &&
		titleLanguage(
			rows.filter((row, index) => row.trim() && !headers.has(index)),
		);
	if (language)
		problems.unshift({
			kind: "noTitle",
			row: 0,
			text: rows[0],
			fixed: (song && titleHeader(language, song)) || "",
		});
	return problems.map((problem) => ({ ...problem, spans: spansOf(problem) }));
}

/** The text with one problem fixed, or unchanged if it's already gone. */
export function fixProblem(
	text: string,
	{ kind, row }: Pick<TranscriptProblem, "kind" | "row">,
	song?: TitleSong,
): string {
	const current = findProblems(text, song).find(
		(problem) => problem.kind === kind && problem.row === row,
	);
	if (!current?.fixed) return text;
	if (kind === "noTitle")
		return `${current.fixed}\n\n${text.replace(/^\s*\n/, "")}`;
	const rows = text.split("\n");
	rows[row] = current.fixed;
	return rows.join("\n");
}
