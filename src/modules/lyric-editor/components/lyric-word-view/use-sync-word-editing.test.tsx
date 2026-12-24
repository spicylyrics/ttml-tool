// @vitest-environment jsdom
import { produce } from "immer";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { newLyricLine, newLyricWord, type TTMLLyric } from "$/types/ttml";
import { useSyncWordEditing } from "./use-sync-word-editing";

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const makeLyric = (): TTMLLyric => {
	const line = newLyricLine();
	const word = {
		...newLyricWord(),
		word: "漢字",
		romanWord: "kanji",
	};
	return {
		lyricLines: [{ ...line, words: [word] }],
		metadata: [],
	} as TTMLLyric;
};

const commitWith = (field: "word" | "romanWord", cancelFirst = false) => {
	let lyric = makeLyric();
	const editLyricLines = (recipe: (state: TTMLLyric) => void) => {
		lyric = produce(lyric, recipe);
	};
	let editing!: ReturnType<typeof useSyncWordEditing>;
	const Probe = () => {
		editing = useSyncWordEditing({
			editLyricLines,
			line: lyric.lyricLines[0],
			wordIndex: 0,
		});
		return null;
	};
	const root = createRoot(document.createElement("div"));
	act(() => root.render(<Probe />));
	act(() => editing.setEditingTextField(field));
	// Escape unmounts the input; the blur that follows must not commit.
	if (cancelFirst) act(() => editing.cancelTextEdit());
	act(() => editing.commitTextEdit(field, "edited"));
	act(() => root.unmount());
	return lyric.lyricLines[0].words[0];
};

describe("useSyncWordEditing text commits", () => {
	it("edits the word or its romanization", () => {
		expect(commitWith("word").word).toBe("edited");
		expect(commitWith("romanWord")).toMatchObject({
			word: "漢字",
			romanWord: "edited",
		});
	});

	it("drops the blur commit that follows an Escape cancel", () => {
		expect(commitWith("word", true).word).toBe("漢字");
	});
});

/** Types word times into one line and returns that line. */
const typeTimes = (
	times: [start: number, end: number][],
	bounds: [start: number, end: number],
	edits: [wordIndex: number, field: "start" | "end", value: string][],
) => {
	let lyric = {
		metadata: [],
		lyricLines: [
			{
				...newLyricLine(),
				startTime: bounds[0],
				endTime: bounds[1],
				words: times.map(([startTime, endTime]) => ({
					...newLyricWord(),
					word: "la",
					startTime,
					endTime,
				})),
			},
		],
	} as TTMLLyric;
	const editLyricLines = (recipe: (state: TTMLLyric) => void) => {
		lyric = produce(lyric, recipe);
	};
	let editing!: ReturnType<typeof useSyncWordEditing>;
	const Probe = ({ wordIndex }: { wordIndex: number }) => {
		editing = useSyncWordEditing({
			editLyricLines,
			line: lyric.lyricLines[0],
			wordIndex,
		});
		return null;
	};
	const root = createRoot(document.createElement("div"));
	for (const [wordIndex, field, value] of edits) {
		act(() => root.render(<Probe wordIndex={wordIndex} />));
		act(() => editing.commitTimeEdit(field, value));
	}
	act(() => root.unmount());
	const { startTime, endTime } = lyric.lyricLines[0];
	return [startTime, endTime];
};

describe("useSyncWordEditing time commits", () => {
	it("gives an untimed line the times typed on its words", () => {
		expect(
			typeTimes(
				[
					[0, 0],
					[0, 0],
				],
				[0, 0],
				[
					[0, "start", "01:25.000"],
					[0, "end", "01:26.000"],
					[1, "start", "01:26.000"],
					[1, "end", "01:27.500"],
				],
			),
		).toEqual([85_000, 87_500]);
	});

	it("moves the line's edges with its first and last word", () => {
		const words: [number, number][] = [
			[1000, 2000],
			[2000, 3000],
		];
		expect(typeTimes(words, [1000, 3000], [[0, "start", "00:01.500"]])).toEqual(
			[1500, 3000],
		);
		expect(typeTimes(words, [1000, 3000], [[1, "end", "00:02.500"]])).toEqual([
			1000, 2500,
		]);
	});

	it("keeps edges set wider than the words, and widens them when a word passes one", () => {
		const words: [number, number][] = [
			[1000, 2000],
			[2000, 3000],
		];
		expect(typeTimes(words, [500, 4000], [[0, "start", "00:01.500"]])).toEqual([
			500, 4000,
		]);
		expect(typeTimes(words, [500, 4000], [[1, "end", "00:05.000"]])).toEqual([
			500, 5000,
		]);
	});

	it("keeps a line's own start when a word without a time gets one", () => {
		const untimed: [number, number] = [0, 0];
		expect(
			typeTimes(
				[untimed, untimed],
				[80_000, 90_000],
				[[0, "start", "01:25.000"]],
			),
		).toEqual([80_000, 90_000]);
		expect(
			typeTimes(
				[[1000, 2000], untimed],
				[500, 4000],
				[[1, "start", "00:03.000"]],
			),
		).toEqual([500, 4000]);
	});
});
