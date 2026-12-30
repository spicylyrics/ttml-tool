// @vitest-environment jsdom
import { enableMapSet } from "immer";
import { atom, createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it } from "vitest";
import {
	lyricLinesAtom,
	selectedWordsAtom,
	ToolMode,
	toolModeAtom,
} from "$/states/main.ts";
import { newLyricLine, newLyricWord } from "$/types/ttml.ts";
import { LyricWordViewEditSpan } from "./LyricWordViewEditSpan";

enableMapSet();
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const lines = ["one", "two", "three"].map((word) => ({
	...newLyricLine(),
	words: [{ ...newLyricWord(), word }],
}));
let root: Root;
let host: HTMLDivElement;
let store: ReturnType<typeof createStore>;

/** The lines the list has mounted, one word each. */
const show = (mounted: typeof lines) =>
	act(() =>
		root.render(
			<Provider store={store}>
				{mounted.map((line) => (
					<LyricWordViewEditSpan
						key={line.id}
						wordAtom={atom(line.words[0])}
						wordIndex={0}
						line={line}
						className={line.words[0].word}
					/>
				))}
			</Provider>,
		),
	);
const span = (word: string) => host.querySelector(`.${word}`) as HTMLElement;
const drag = (type: string, target: HTMLElement, types: string[] = []) => {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true });
	Object.assign(event, { dataTransfer: { types } });
	act(() => target.dispatchEvent(event));
	return event;
};
const text = () =>
	store
		.get(lyricLinesAtom)
		.lyricLines.map((line) => line.words.map(({ word }) => word).join(" "));

beforeEach(() => {
	store = createStore();
	store.set(lyricLinesAtom, { metadata: [], lyricLines: lines });
	store.set(toolModeAtom, ToolMode.Edit);
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
	show(lines);
});

afterEach(() => {
	act(() => root.unmount());
	host.remove();
});

it("moves a dragged word", () => {
	drag("dragstart", span("one"));
	drag("drop", span("two"));
	expect(text()).toEqual(["", "one two", "three"]);
});

it("moves nothing for a file dropped after the dragged word's line unmounted", () => {
	const source = span("one");
	drag("dragstart", source);
	// Dragging to the edge scrolls the list, which unmounts the line. The
	// browser's dragend then has no React element to reach.
	show(lines.slice(1));
	drag("dragend", source);
	expect([...store.get(selectedWordsAtom)]).toEqual([lines[0].words[0].id]);

	expect(drag("dragover", span("three"), ["Files"]).defaultPrevented).toBe(
		false,
	);
	drag("drop", span("three"), ["Files"]);
	expect(text()).toEqual(["one", "two", "three"]);
});

it("ends the drag on drop, even with its line unmounted", () => {
	drag("dragstart", span("one"));
	show(lines.slice(1));
	drag("drop", span("two"));
	expect(text()).toEqual(["", "one two", "three"]);
	drag("drop", span("three"));
	expect(text()).toEqual(["", "one two", "three"]);
});
