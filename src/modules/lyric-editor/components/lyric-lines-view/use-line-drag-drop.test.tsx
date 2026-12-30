// @vitest-environment jsdom
import { createStore, Provider, useAtomValue } from "jotai";
import { useSetImmerAtom } from "jotai-immer";
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { lyricLinesAtom, selectedLinesAtom, ToolMode } from "$/states/main";
import { newLyricLine, newLyricWord } from "$/types/ttml";
import { lyricLinesOnlyAtom } from "../../states/document-structure";
import styles from "../index.module.css";
import { useLineDragDrop } from "./use-line-drag-drop";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const ROW = 40;
const NAMES = Array.from({ length: 20 }, (_, index) => `line${index}`);
let store: ReturnType<typeof createStore>;
let root: Root;
let host: HTMLDivElement;
let frames: FrameRequestCallback[];

function List() {
	const viewElRef = useRef<HTMLDivElement>(null);
	const editLyric = useAtomValue(lyricLinesOnlyAtom);
	const editLyricLines = useSetImmerAtom(lyricLinesAtom);
	const lines = useAtomValue(lyricLinesAtom).lyricLines;
	useLineDragDrop({
		viewElRef,
		editLyric,
		toolMode: ToolMode.Edit,
		store,
		editLyricLines,
	});
	return (
		<div ref={viewElRef} data-view="">
			{lines.map((line) => (
				<div key={line.id} data-lyric-line-id={line.id} />
			))}
		</div>
	);
}

const view = () => host.querySelector("[data-view]") as HTMLElement;
const row = (id: string) =>
	host.querySelector(`[data-lyric-line-id="${id}"]`) as HTMLElement;
const order = () => store.get(lyricLinesAtom).lyricLines.map((line) => line.id);
const pointer = (type: string, target: Element, y: number) =>
	act(() =>
		target.dispatchEvent(
			Object.assign(
				new MouseEvent(type, { bubbles: true, clientX: 10, clientY: y }),
				{ pointerId: 1, isPrimary: true },
			),
		),
	);
const wheel = (deltaY: number) =>
	act(() =>
		view().dispatchEvent(
			new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaY }),
		),
	);
const runFrames = () =>
	act(() => {
		for (const frame of frames.splice(0)) frame(performance.now());
	});

beforeEach(() => {
	frames = [];
	vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
		frames.push(callback),
	);
	vi.stubGlobal("cancelAnimationFrame", () => {
		frames = [];
	});
	store = createStore();
	store.set(lyricLinesAtom, {
		metadata: [],
		lyricLines: NAMES.map((id) => ({
			...newLyricLine(),
			id,
			words: [{ ...newLyricWord(), word: id }],
		})),
	});
	store.set(selectedLinesAtom, new Set(["line0"]));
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
	// A 400px view of 40px rows that scrolls.
	Object.defineProperties(view(), {
		scrollHeight: { value: NAMES.length * ROW },
		clientHeight: { value: 400 },
	});
	view().getBoundingClientRect = () => ({ top: 0, bottom: 400 }) as DOMRect;
	for (const [index, id] of NAMES.entries()) {
		Object.defineProperty(row(id), "clientHeight", { value: ROW });
		row(id).setPointerCapture = () => {};
		row(id).getBoundingClientRect = () =>
			({ top: index * ROW - view().scrollTop }) as DOMRect;
	}
	document.elementFromPoint = (_x, y) =>
		row(NAMES[Math.floor((y + view().scrollTop) / ROW)] ?? "");
});

afterEach(() => {
	act(() => root.unmount());
	host.remove();
	vi.unstubAllGlobals();
	Reflect.deleteProperty(document, "elementFromPoint");
});

/** Drags line0 over the bottom half of line5, without letting go. */
const dragOverLine5 = () => {
	pointer("pointerdown", row("line0"), 10);
	pointer("pointermove", row("line0"), 5 * ROW + 30);
	runFrames();
	expect(row("line5").classList.contains(styles.dropBottom)).toBe(true);
};

it("moves the drop marker with the wheel while the pointer stays still", () => {
	dragOverLine5();
	wheel(4 * ROW);
	runFrames();
	expect(row("line5").classList.contains(styles.dropBottom)).toBe(false);
	expect(row("line9").classList.contains(styles.dropBottom)).toBe(true);
});

it("drops where the pointer is after a wheel scroll, even before the next frame", () => {
	dragOverLine5();
	wheel(4 * ROW);
	pointer("pointerup", row("line0"), 5 * ROW + 30);
	expect(order().indexOf("line0")).toBe(9);
	expect(order()[8]).toBe("line9");
});
