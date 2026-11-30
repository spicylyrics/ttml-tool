import type { createStore } from "jotai";
import {
	lyricLinesAtom,
	selectedLinesAtom,
	selectedWordsAtom,
} from "$/states/main";
import { type CombineOptions, combineSelection } from "./combine-words";

type Store = ReturnType<typeof createStore>;

/**
 * Combines the selected words of a line and selects the combined word, so in
 * Time mode the sync keys carry on from it. Returns false when there was
 * nothing to combine.
 */
export function applyCombine(
	store: Store,
	lineIndex: number,
	options: CombineOptions,
): boolean {
	const document = store.get(lyricLinesAtom);
	const result = combineSelection(
		document.lyricLines,
		lineIndex,
		store.get(selectedWordsAtom),
		options,
	);
	if (!result) return false;
	store.set(lyricLinesAtom, { ...document, lyricLines: result.lines });
	if (result.combinedId) {
		store.set(selectedWordsAtom, new Set([result.combinedId]));
		store.set(selectedLinesAtom, new Set([result.lines[lineIndex].id]));
	}
	return true;
}
