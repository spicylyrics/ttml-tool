// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act, type DragEvent } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { draggingIdAtom } from "$/modules/lyric-editor/components/lyric-line-view-states";
import { lyricLinesAtom } from "$/states/main";
import { newLyricLine, newLyricWord } from "$/types/ttml";
import { spectrogramSelectionAtom } from "../states";
import { useSpectrogramTransfers } from "./useSpectrogramTransfers";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

it("splits a dropped line's range between its words, not its spaces", () => {
	const store = createStore();
	const line = {
		...newLyricLine(),
		words: ["red", " ", "s", " ", "blue"].map((word) => ({
			...newLyricWord(),
			word,
		})),
	};
	store.set(lyricLinesAtom, {
		...store.get(lyricLinesAtom),
		lyricLines: [line],
	});
	store.set(draggingIdAtom, line.id);
	store.set(spectrogramSelectionAtom, { start: 1_000, end: 1_800 });

	let transfers!: ReturnType<typeof useSpectrogramTransfers>;
	function Harness() {
		transfers = useSpectrogramTransfers(store);
		return null;
	}
	const root = createRoot(document.createElement("div"));
	act(() =>
		root.render(
			<Provider store={store}>
				<Harness />
			</Provider>,
		),
	);
	act(() =>
		transfers.handleDrop({
			preventDefault() {},
		} as unknown as DragEvent<HTMLDivElement>),
	);

	const [dropped] = store.get(lyricLinesAtom).lyricLines;
	expect(dropped).toMatchObject({ startTime: 1_000, endTime: 1_800 });
	expect(dropped.words.map((w) => [w.word, w.endTime - w.startTime])).toEqual([
		["red", 300],
		[" ", 0],
		["s", 100],
		[" ", 0],
		["blue", 400],
	]);
	act(() => root.unmount());
});
