// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { audioPlayingAtom } from "$/modules/audio/states";
import { spectrogramScrollLeftAtom } from "$/modules/spectrogram/states";
import { spectrogramLanesEnabledAtom } from "$/modules/spectrogram/states/lanes";
import {
	timeShiftPreviewActiveAtom,
	timeShiftPreviewOffsetAtom,
	timeShiftPreviewScopeAtom,
} from "$/states/dialogs";
import {
	lyricLinesAtom,
	selectedLinesAtom,
	showUnselectedLinesAtom,
	ToolMode,
	toolModeAtom,
} from "$/states/main";
import { type LyricLine, newLyricLine, newLyricWord } from "$/types/ttml";
import { LyricTimelineOverlay } from "./LyricTimelineOverlay";

const { renderWord } = vi.hoisted(() => ({ renderWord: vi.fn() }));
vi.mock("./LyricWordSegment.tsx", () => ({
	LyricWordSegment: ({ segment }: { segment: { word: string } }) => {
		renderWord(segment.word);
		return <span>{segment.word}</span>;
	},
}));
vi.mock("./DividerSegment.tsx", () => ({ DividerSegment: () => null }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const makeLine = (
	word: string,
	startTime: number,
	endTime: number,
	isBG = false,
): LyricLine => ({
	...newLyricLine(),
	isBG,
	startTime,
	endTime,
	words: [{ ...newLyricWord(), word, startTime, endTime }],
});

function setup() {
	vi.clearAllMocks();
	// The toggle persists, so one test must not leave it off for the next.
	localStorage.clear();
	const store = createStore();
	const alone = makeLine("alone", 0, 500);
	const main = makeLine("main", 1000, 3000);
	const bg = makeLine("echo", 1500, 2500, true);
	store.set(lyricLinesAtom, { metadata: [], lyricLines: [alone, main, bg] });
	store.set(showUnselectedLinesAtom, true);
	store.set(spectrogramScrollLeftAtom, 0);
	const container = document.createElement("div");
	const root = createRoot(container);
	act(() =>
		root.render(
			<Provider store={store}>
				<LyricTimelineOverlay clientWidth={1000} />
			</Provider>,
		),
	);
	return { store, container, root, alone, main, bg };
}

/** Each line box as [text, top, height]. */
const boxes = (container: HTMLElement) =>
	[...container.querySelectorAll<HTMLElement>('[aria-label="Lyric Line"]')].map(
		(box) => [box.textContent, box.style.top, box.style.height],
	);

describe("spectrogram overlay rows", () => {
	it("splits the height only between lines that overlap", () => {
		const { container, root } = setup();
		try {
			expect(boxes(container)).toEqual([
				["alone", "", ""],
				["main", "0%", "50%"],
				["echo", "50%", "50%"],
			]);
		} finally {
			act(() => root.unmount());
		}
	});

	it("draws every line full height while turned off", () => {
		const { store, container, root } = setup();
		try {
			act(() => store.set(spectrogramLanesEnabledAtom, false));
			expect(boxes(container).every(([, , height]) => height === "")).toBe(
				true,
			);
		} finally {
			act(() => root.unmount());
		}
	});

	it("holds the rows while syncing and updates them on pause", () => {
		const { store, container, root, alone, main } = setup();
		try {
			act(() => {
				store.set(toolModeAtom, ToolMode.Sync);
				store.set(audioPlayingAtom, true);
			});
			act(() =>
				store.set(lyricLinesAtom, {
					metadata: [],
					lyricLines: [alone, main],
				}),
			);
			expect(boxes(container)[1]).toEqual(["main", "0%", "50%"]);
			act(() => store.set(audioPlayingAtom, false));
			expect(boxes(container)[1]).toEqual(["main", "", ""]);
		} finally {
			act(() => root.unmount());
		}
	});

	it("gives the height back once the overlap is gone", () => {
		const { store, container, root, alone, main } = setup();
		try {
			act(() =>
				store.set(lyricLinesAtom, {
					metadata: [],
					lyricLines: [alone, main],
				}),
			);
			expect(boxes(container)).toEqual([
				["alone", "", ""],
				["main", "", ""],
			]);
		} finally {
			act(() => root.unmount());
		}
	});

	it("gives a line shown alone the full height", () => {
		const { store, container, root, main, bg } = setup();
		try {
			act(() => {
				store.set(showUnselectedLinesAtom, false);
				store.set(selectedLinesAtom, new Set([main.id]));
			});
			expect(boxes(container)).toEqual([["main", "", ""]]);
			act(() => store.set(selectedLinesAtom, new Set([main.id, bg.id])));
			expect(boxes(container)).toEqual([
				["main", "0%", "50%"],
				["echo", "50%", "50%"],
			]);
		} finally {
			act(() => root.unmount());
		}
	});

	it("ignores the selection while every line shows", () => {
		const { store, container, root, main, bg } = setup();
		try {
			const before = boxes(container);
			act(() => store.set(selectedLinesAtom, new Set([main.id])));
			expect(boxes(container)).toEqual(before);
			act(() => store.set(selectedLinesAtom, new Set([bg.id])));
			expect(boxes(container)).toEqual(before);
		} finally {
			act(() => root.unmount());
		}
	});

	it("keeps a lone line full height through a sync pass", () => {
		const { store, container, root, alone, main, bg } = setup();
		try {
			act(() => {
				store.set(toolModeAtom, ToolMode.Sync);
				store.set(audioPlayingAtom, true);
				store.set(selectedLinesAtom, new Set([main.id]));
			});
			// Held rows, now out of date: main and echo no longer overlap.
			act(() =>
				store.set(lyricLinesAtom, {
					metadata: [],
					lyricLines: [alone, { ...main, endTime: 1500 }, bg],
				}),
			);
			const held = boxes(container);
			expect(held[1]).toEqual(["main", "0%", "50%"]);

			act(() => store.set(showUnselectedLinesAtom, false));
			expect(boxes(container)).toEqual([["main", "", ""]]);
			act(() => store.set(selectedLinesAtom, new Set([bg.id])));
			expect(boxes(container)).toEqual([["echo", "", ""]]);

			act(() => store.set(showUnselectedLinesAtom, true));
			expect(boxes(container)).toEqual(held);
		} finally {
			act(() => root.unmount());
		}
	});

	it("keeps rows for hidden lines that a time shift preview draws", () => {
		const { store, container, root, main } = setup();
		try {
			act(() => {
				store.set(showUnselectedLinesAtom, false);
				store.set(selectedLinesAtom, new Set([main.id]));
				store.set(timeShiftPreviewActiveAtom, true);
				store.set(timeShiftPreviewOffsetAtom, 100);
				store.set(timeShiftPreviewScopeAtom, "all");
			});
			const ghosts = [
				...container.querySelectorAll<HTMLElement>("[style*='height']"),
			].map((box) => [box.textContent, box.style.top, box.style.height]);
			expect(ghosts).toContainEqual(["main", "0%", "50%"]);
			expect(ghosts).toContainEqual(["echo", "50%", "50%"]);

			act(() => store.set(timeShiftPreviewScopeAtom, "selected"));
			expect(boxes(container)[0]).toEqual(["main", "", ""]);
		} finally {
			act(() => root.unmount());
		}
	});

	it("re-renders only the edited line on a timing change", () => {
		const { store, root, alone, main, bg } = setup();
		try {
			expect(renderWord).toHaveBeenCalledTimes(3);
			act(() =>
				store.set(lyricLinesAtom, {
					metadata: [],
					lyricLines: [
						alone,
						main,
						{
							...bg,
							endTime: 2600,
							words: [{ ...bg.words[0], endTime: 2600 }],
						},
					],
				}),
			);
			expect(renderWord.mock.calls.map(([word]) => word)).toEqual([
				"alone",
				"main",
				"echo",
				"echo",
			]);
		} finally {
			act(() => root.unmount());
		}
	});
});
