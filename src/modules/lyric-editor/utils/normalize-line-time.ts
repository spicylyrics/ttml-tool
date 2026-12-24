import type { LyricLine, LyricWord } from "$/types/ttml";

const isTimedText = (word: LyricWord) =>
	word.word.trim() !== "" && (word.startTime > 0 || word.endTime > 0);

/**
 * Re-derives a line's start and end from its first and last timed words.
 * Blank and untimed words are skipped, so deleting the last sung word pulls
 * the line end back even when a trailing space is left behind. A line with
 * no timed words keeps its bounds.
 */
export function normalizeLineTime(line: LyricLine) {
	const first = line.words.find(isTimedText);
	let last: LyricWord | undefined;
	for (let i = line.words.length - 1; i >= 0 && !last; i--) {
		if (isTimedText(line.words[i])) last = line.words[i];
	}
	if (!first || !last) return;
	line.startTime = first.startTime;
	line.endTime = last.endTime || line.endTime;
}

/** Whether neither the line's start nor any of its sung words has a time yet. */
export const isUntimedLine = (line: LyricLine) =>
	line.startTime === 0 && !line.words.some(isTimedText);

/**
 * Sets one edge of a word, and moves the line's edge along when this word set
 * it or now passes it. A line edge set wider than its words stays put. Mutates
 * `line` (an Immer draft is fine).
 */
export function setWordEdge(
	line: LyricLine,
	word: LyricWord,
	edge: "startTime" | "endTime",
	time: number,
) {
	const isStart = edge === "startTime";
	const passes = (value: number) =>
		isStart ? value <= line.startTime : value >= line.endTime;
	// A word with no time yet has 0 here, which didn't set an edge that has one.
	const ownsEdge = passes(word[edge]) && (word[edge] > 0 || line[edge] === 0);
	word[edge] = time;
	if (!ownsEdge && !passes(time)) return;
	const edges = line.words.filter(isTimedText).map((item) => item[edge]);
	if (edges.length > 0)
		line[edge] = isStart ? Math.min(...edges) : Math.max(...edges);
}

/**
 * The time a word inserted at `index` starts from: where the word it goes in
 * front of starts, else where the closest timed word before it ends, else
 * where the next one starts. Untimed spaces are passed over.
 */
export function insertedWordTime(words: LyricWord[], index: number): number {
	const isTimed = (word: LyricWord) => word.startTime > 0 || word.endTime > 0;
	const target = words[index];
	if (target && isTimed(target)) return target.startTime;
	const previous = words.slice(0, index).reverse().find(isTimed);
	if (previous) return previous.endTime;
	return words.slice(index).find(isTimed)?.startTime ?? 0;
}

/**
 * Removes the given words and re-derives the bounds of every line that lost a
 * word. Mutates `lines` (an Immer draft is fine).
 */
export function deleteWordsFromLines(
	lines: LyricLine[],
	wordIds: ReadonlySet<string>,
) {
	for (const line of lines) {
		const remaining = line.words.filter((w) => !wordIds.has(w.id));
		if (remaining.length === line.words.length) continue;
		line.words = remaining;
		normalizeLineTime(line);
	}
}
