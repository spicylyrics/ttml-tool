// @vitest-environment jsdom
import { enableMapSet } from "immer";
import { createStore } from "jotai";
import { withImmer } from "jotai-immer";
import type { MouseEvent } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import {
	lyricLinesAtom,
	selectedLinesAtom,
	selectedWordsAtom,
	ToolMode,
} from "$/states/main";
import { type LyricLine, newLyricLine, newLyricWord } from "$/types/ttml";
import { useLineInteractions } from "./use-line-interactions";

enableMapSet();

const makeLine = (...words: string[]): LyricLine => ({
	...newLyricLine(),
	words: words.map((word) => ({ ...newLyricWord(), word })),
});

let store: ReturnType<typeof createStore>;
let first: LyricLine;
let second: LyricLine;

beforeEach(() => {
	store = createStore();
	first = makeLine("one", " ", "two");
	second = makeLine(" ", "three", "four");
	store.set(lyricLinesAtom, { metadata: [], lyricLines: [first, second] });
	store.set(selectedLinesAtom, new Set([first.id]));
	store.set(selectedWordsAtom, new Set([first.words[2].id]));
});

/** A click on a line, beside its words. */
const click = (
	line: LyricLine,
	toolMode: ToolMode,
	keys: Partial<MouseEvent<HTMLDivElement>> = {},
) => {
	const { onClick } = useLineInteractions({
		line,
		lineIndex: line === first ? 0 : 1,
		toolMode,
		blockDragRef: { current: false },
		store,
		setSelectedLines: (recipe) =>
			store.set(withImmer(selectedLinesAtom), recipe),
		setSelectedWords: (recipe) =>
			store.set(withImmer(selectedWordsAtom), recipe),
	});
	onClick({
		target: document.body,
		stopPropagation() {},
		preventDefault() {},
		...keys,
	} as MouseEvent<HTMLDivElement>);
};

const words = () => [...store.get(selectedWordsAtom)];
const lines = () => [...store.get(selectedLinesAtom)];

describe("clicking a line beside its words", () => {
	it("keeps the selected word in Time mode when it is on that line", () => {
		click(first, ToolMode.Sync);
		expect(words()).toEqual([first.words[2].id]);
		expect(lines()).toEqual([first.id]);
	});

	it("starts at another line's first word in Time mode, past blanks", () => {
		click(second, ToolMode.Sync);
		expect(words()).toEqual([second.words[1].id]);
		expect(lines()).toEqual([second.id]);
	});

	it("selects no word on a line without any", () => {
		const empty = makeLine(" ");
		click(empty, ToolMode.Sync);
		expect(words()).toEqual([]);
		expect(lines()).toEqual([empty.id]);
	});

	it.each([
		["Shift", { shiftKey: true }],
		["Ctrl", { ctrlKey: true }],
	])("%s-click in Time mode selects lines only", (_key, keys) => {
		click(second, ToolMode.Sync, keys);
		expect(lines()).toEqual([first.id, second.id]);
		expect(words()).toEqual([]);
	});

	it("still clears the word in Edit mode", () => {
		click(first, ToolMode.Edit);
		expect(words()).toEqual([]);
		expect(lines()).toEqual([first.id]);
	});
});
