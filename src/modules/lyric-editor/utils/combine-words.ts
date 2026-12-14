import { getLearnedWordParts } from "$/modules/segmentation/utils/learned-rules";
import { type LyricLine, type LyricWord, newLyricWord } from "$/types/ttml";

export interface CombineWordSelection {
	firstIndex: number;
	isContiguous: boolean;
	words: LyricWord[];
}

export function getCombineWordSelection(
	words: LyricWord[],
	selectedWordIds: ReadonlySet<string>,
): CombineWordSelection | null {
	const selectedIndices: number[] = [];
	const selectedWords: LyricWord[] = [];

	for (let index = 0; index < words.length; index++) {
		if (!selectedWordIds.has(words[index].id)) continue;
		selectedIndices.push(index);
		selectedWords.push(words[index]);
	}

	if (selectedWords.length < 2) return null;

	return {
		firstIndex: selectedIndices[0],
		isContiguous: selectedIndices.every(
			(index, selectionIndex) => index === selectedIndices[0] + selectionIndex,
		),
		words: selectedWords,
	};
}

/**
 * Joins the parts' romanizations. A word boundary inside the selection (a
 * whitespace-only word, or a part ending in whitespace) becomes one space when
 * romanization sits on both sides of it; syllables of one word join directly.
 */
export function combineRomanWords(words: LyricWord[]): string {
	let result = "";
	let pendingSpace = false;
	for (const word of words) {
		const roman = word.romanWord.trim();
		if (roman) {
			if (pendingSpace && result) result += " ";
			result += roman;
			pendingSpace = false;
		}
		if (/\s$/u.test(word.word) || word.word.trim().length === 0) {
			pendingSpace = true;
		}
	}
	return result;
}

const isUntimed = (word: LyricWord) =>
	word.startTime === 0 && word.endTime === 0;

/**
 * The span of the parts that have timing, so combining a synced syllable with
 * one not synced yet doesn't end the word at 0. A word synced mid-way can have
 * no end yet; the result never ends before it starts.
 */
function combinedTiming(words: LyricWord[]) {
	const timed = words.filter((word) => !isUntimed(word));
	if (timed.length === 0) return { startTime: 0, endTime: 0 };
	const startTime = Math.min(...timed.map((word) => word.startTime));
	const endTime = Math.max(...timed.map((word) => word.endTime));
	return { startTime, endTime: Math.max(startTime, endTime) };
}

function createCombinedWord(words: LyricWord[]): LyricWord {
	const combinedWord = newLyricWord();
	combinedWord.word = words.map((word) => word.word).join("");
	Object.assign(combinedWord, combinedTiming(words));
	combinedWord.romanWord = combineRomanWords(words);
	return combinedWord;
}

/** Preserves the existing one-off behavior, including non-adjacent selections. */
export function combineSelectedWords(
	words: LyricWord[],
	selectedWordIds: ReadonlySet<string>,
): LyricWord[] {
	const selection = getCombineWordSelection(words, selectedWordIds);
	if (!selection) return words;

	const remainingWords = words.filter((word) => !selectedWordIds.has(word.id));
	remainingWords.splice(
		selection.firstIndex,
		0,
		createCombinedWord(selection.words),
	);
	return remainingWords;
}

function tokenMatches(
	candidate: LyricWord,
	target: LyricWord,
	ignoreCase: boolean,
): boolean {
	if (!ignoreCase) return candidate.word === target.word;

	const candidateParts = getLearnedWordParts(candidate.word);
	const targetParts = getLearnedWordParts(target.word);
	if (!candidateParts || !targetParts) return candidate.word === target.word;
	return candidateParts.key === targetParts.key;
}

/** Combines left-to-right, non-overlapping matches within one lyric line. */
export function combineMatchingWordSequences(
	words: LyricWord[],
	targetWords: LyricWord[],
	ignoreCase: boolean,
): LyricWord[] {
	if (targetWords.length < 2 || words.length < targetWords.length) return words;

	const result: LyricWord[] = [];
	let matched = false;
	for (let index = 0; index < words.length; ) {
		const isMatch = targetWords.every((targetWord, offset) => {
			const candidate = words[index + offset];
			return candidate
				? tokenMatches(candidate, targetWord, ignoreCase)
				: false;
		});

		if (isMatch) {
			matched = true;
			result.push(
				createCombinedWord(words.slice(index, index + targetWords.length)),
			);
			index += targetWords.length;
		} else {
			result.push(words[index]);
			index++;
		}
	}

	return matched ? result : words;
}

export interface CombineOptions {
	/** Also combine the same run of words everywhere it appears. */
	applyToAll: boolean;
	ignoreCase: boolean;
}

/** Where a word starts in its line's text; combining never moves text. */
const textOffset = (words: readonly LyricWord[], index: number) =>
	words.slice(0, index).reduce((sum, word) => sum + word.word.length, 0);

/**
 * Combines the selected words of one line, or with `applyToAll` (contiguous
 * selections only) the same run in every line. Returns the new lines and the
 * combined word in the source line, so it can stay selected.
 */
export function combineSelection(
	lines: readonly LyricLine[],
	lineIndex: number,
	selectedWordIds: ReadonlySet<string>,
	options: CombineOptions,
): { lines: LyricLine[]; combinedId: string | undefined } | null {
	const source = lines[lineIndex];
	if (!source) return null;
	const selection = getCombineWordSelection(source.words, selectedWordIds);
	if (!selection) return null;
	const everywhere = options.applyToAll && selection.isContiguous;
	const next = lines.map((line, index) => {
		const words = everywhere
			? combineMatchingWordSequences(
					line.words,
					selection.words,
					options.ignoreCase,
				)
			: index === lineIndex
				? combineSelectedWords(line.words, selectedWordIds)
				: line.words;
		return words === line.words ? line : { ...line, words };
	});

	const start = textOffset(source.words, selection.firstIndex);
	const oldIds = new Set(source.words.map((word) => word.id));
	const combined = next[lineIndex].words.find(
		(word, index, words) =>
			!oldIds.has(word.id) && textOffset(words, index) === start,
	);
	return { lines: next, combinedId: combined?.id };
}
