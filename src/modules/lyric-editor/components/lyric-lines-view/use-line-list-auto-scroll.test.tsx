// @vitest-environment jsdom
import { createStore, Provider, useStore } from "jotai";
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { audioPlayingAtom, currentTimeAtom } from "$/modules/audio/states";
import { editAutoScrollAtom } from "$/modules/settings/states/sync.ts";
import { lyricLinesAtom, ToolMode } from "$/states/main.ts";
import { newLyricLine, newLyricWord } from "$/types/ttml.ts";
import { AUTO_SCROLL_PAUSE_MS } from "../selection-scroll";
import { useLineListAutoScroll } from "./use-line-list-auto-scroll";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const scrollToLineIndex = vi.fn();
const noop = () => {};
let root: Root;
let host: HTMLDivElement;
let store: ReturnType<typeof createStore>;

function List() {
	const viewElRef = useRef<HTMLDivElement>(null);
	useLineListAutoScroll({
		viewElRef,
		toolMode: ToolMode.Edit,
		store: useStore(),
		scrollToIndex: undefined,
		lastSelectionScrolledIndexRef: useRef<number | undefined>(undefined),
		lastPlaybackScrolledIndexRef: useRef<number | undefined>(undefined),
		scrollRafRef: useRef<number | null>(null),
		isProgrammaticScrollRef: useRef(false),
		lastProgrammaticScrollTimeRef: useRef(0),
		cancelScrollAnimation: noop,
		updateEditorAnchor: noop,
		scrollToLineIndex,
	});
	return (
		<div ref={viewElRef}>
			<input />
		</div>
	);
}

beforeEach(() => {
	vi.useFakeTimers();
	scrollToLineIndex.mockClear();
	store = createStore();
	store.set(lyricLinesAtom, {
		metadata: [],
		lyricLines: [0, 1000].map((startTime) => ({
			...newLyricLine(),
			startTime,
			endTime: startTime + 1000,
			words: [
				{ ...newLyricWord(), word: "a", startTime, endTime: startTime + 1000 },
			],
		})),
	});
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
	act(() =>
		root.render(
			<Provider store={store}>
				<List />
			</Provider>,
		),
	);
	act(() => {
		store.set(editAutoScrollAtom, true);
		store.set(currentTimeAtom, 1500);
		store.set(audioPlayingAtom, true);
	});
});

afterEach(() => {
	act(() => root.unmount());
	host.remove();
	vi.useRealTimers();
});

const typeThenWait = () =>
	act(() => {
		host
			.querySelector("input")
			?.dispatchEvent(
				new KeyboardEvent("keydown", { key: "a", bubbles: true }),
			);
		vi.advanceTimersByTime(AUTO_SCROLL_PAUSE_MS + 100);
	});

it("goes back to the playing line after a pause", () => {
	typeThenWait();
	expect(scrollToLineIndex).toHaveBeenCalledWith(1, true);
});

it("stays put while a field is being edited", () => {
	act(() => host.querySelector("input")?.focus());
	typeThenWait();
	expect(scrollToLineIndex).not.toHaveBeenCalled();
});
