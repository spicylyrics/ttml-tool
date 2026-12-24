// @vitest-environment jsdom
import { Theme } from "@radix-ui/themes";
import { produce } from "immer";
import { atom, createStore, Provider } from "jotai";
import { act, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { lyricLinesAtom, ToolMode } from "$/states/main";
import { newLyricLine, type TTMLLyric } from "$/types/ttml";
import { LineWordRow } from "./line-word-row";

vi.mock("../lyric-word-view.tsx", () => ({ default: () => null }));
vi.mock("../roman-word-view.tsx", () => ({ RomanWordView: () => null }));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let store: ReturnType<typeof createStore>;
let host: HTMLDivElement;
let root: Root;

/** Shows only the given lines, as the list does when it scrolls. */
const show = (...lineIndexes: number[]) =>
	act(() =>
		root.render(
			<Provider store={store}>
				<Theme>
					{lineIndexes.map((lineIndex) => {
						const line = store.get(lyricLinesAtom).lyricLines[lineIndex];
						return (
							<LineWordRow
								key={line.id}
								lineIndex={lineIndex}
								t={
									((key: string, fallback?: string) =>
										fallback ?? key) as ComponentProps<typeof LineWordRow>["t"]
								}
								line={line}
								words={[]}
								toolMode={ToolMode.Edit}
								editLyricLines={(edit) =>
									store.set(lyricLinesAtom, (lyric: TTMLLyric) =>
										produce(lyric, edit),
									)
								}
								showTimestamps={false}
								store={store}
								wordsContainerRef={{ current: null }}
								showWordRomanizationInput={false}
								wordTexts={[]}
								editingRomanWordIndexAtom={atom<number | null>(null)}
								legacySpaceLabels={false}
								syncWordWrap={false}
								enableInsert={false}
							/>
						);
					})}
				</Theme>
			</Provider>,
		),
	);
const field = () => host.querySelector("input") as HTMLInputElement;
const type = (value: string) =>
	act(() => {
		Object.getOwnPropertyDescriptor(
			HTMLInputElement.prototype,
			"value",
		)?.set?.call(field(), value);
		field().dispatchEvent(new Event("input", { bubbles: true }));
	});

beforeEach(() => {
	store = createStore();
	store.set(lyricLinesAtom, {
		metadata: [],
		lyricLines: [newLyricLine(), newLyricLine()],
	});
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
});

afterEach(() => {
	act(() => root.unmount());
	host.remove();
});

it("keeps an unfinished word while its line is scrolled out of the list", () => {
	show(0);
	type("hel");
	show(1);
	expect(field().value).toBe("");
	show(0);
	expect(field().value).toBe("hel");
	expect(store.get(lyricLinesAtom).lyricLines[0].words).toEqual([]);
});

it("forgets the word once it is added or cleared", () => {
	show(0);
	type("hello");
	act(() =>
		field().dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
		),
	);
	expect(store.get(lyricLinesAtom).lyricLines[0].words[0].word).toBe("hello");
	expect(field().value).toBe("");
	show(1);
	show(0);
	expect(field().value).toBe("");

	type("x");
	type("");
	show(1);
	show(0);
	expect(field().value).toBe("");
});
