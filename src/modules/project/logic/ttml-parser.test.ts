// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { newLyricLine, newLyricWord } from "../../../types/ttml";
import {
	appendParentBeforeNestedLines,
	parseLyric,
	separateTrailingWhitespace,
} from "./ttml-parser";

describe("separateTrailingWhitespace", () => {
	it("keeps timing, identity, metadata on the trimmed syllable", () => {
		const word = {
			...newLyricWord(),
			word: " hello  \t",
			startTime: 100,
			endTime: 400,
			obscene: true,
			emptyBeat: 2,
			romanWord: "he-lo",
		};
		const [syllable, spaces] = separateTrailingWhitespace([word]);
		expect(syllable).toEqual({ ...word, word: " hello" });
		expect(spaces).toEqual({ ...newLyricWord(), id: spaces.id, word: "  \t" });
		expect(spaces.id).not.toBe(word.id);
		expect(word.word).toBe(" hello  \t");
	});

	it("preserves whitespace-only spans and words without trailing whitespace", () => {
		const words = [
			{ ...newLyricWord(), word: "  ", startTime: 100, endTime: 200 },
			{ ...newLyricWord(), word: "hello" },
			newLyricWord(),
		];
		expect(separateTrailingWhitespace(words)).toEqual(words);
	});

	it("splits Unicode whitespace and remains stable when applied again", () => {
		const words = separateTrailingWhitespace([
			{ ...newLyricWord(), word: "hello\u00a0\u3000" },
		]);
		expect(words.map((word) => word.word)).toEqual(["hello", "\u00a0\u3000"]);
		expect(separateTrailingWhitespace(words)).toEqual(words);
		expect(new Set(words.map((word) => word.id)).size).toBe(words.length);
	});

	it("handles a huge whitespace run before text in linear time", () => {
		// A backtracking /\s+$/ takes minutes on this input.
		const word = { ...newLyricWord(), word: `a${" ".repeat(200_000)}b  ` };
		const words = separateTrailingWhitespace([word]);
		expect(words.map((w) => w.word)).toEqual([
			`a${" ".repeat(200_000)}b`,
			"  ",
		]);
	});
});

describe("appendParentBeforeNestedLines", () => {
	it("keeps every nested background line after its parent", () => {
		const existing = { ...newLyricLine(), id: "existing" };
		const parent = { ...newLyricLine(), id: "main" };
		parent.words = [{ ...newLyricWord(), word: "Main" }];
		const lines = [
			existing,
			{ ...newLyricLine(), id: "bg-1", isBG: true },
			{ ...newLyricLine(), id: "bg-2", isBG: true },
			{ ...newLyricLine(), id: "bg-3", isBG: true },
		];

		appendParentBeforeNestedLines(lines, 1, parent);

		expect(lines.map((line) => line.id)).toEqual([
			"existing",
			"main",
			"bg-1",
			"bg-2",
			"bg-3",
		]);
	});

	it("does not create an empty parent for a standalone background line", () => {
		const parent = { ...newLyricLine(), id: "empty-main" };
		const lines = [{ ...newLyricLine(), id: "standalone-bg", isBG: true }];

		appendParentBeforeNestedLines(lines, 0, parent);

		expect(lines.map((line) => line.id)).toEqual(["standalone-bg"]);
	});
});

describe("line-synced lines", () => {
	const NS =
		'xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" xmlns:itunes="http://music.apple.com/lyric-ttml-internal"';
	const open = (body: string) =>
		parseLyric(`<tt ${NS}><head/><body><div>${body}</div></body></tt>`);
	const wordLine =
		'<p begin="00:01.000" end="00:02.000"><span begin="00:01.000" end="00:01.500">Hi</span> <span begin="00:01.500" end="00:02.000">there</span></p>';
	const bareLine = '<p begin="00:02.000" end="00:03.000">Bitch</p>';

	it("keeps a song of plain-text lines line-synced", () => {
		const lyric = open(
			`${bareLine}<p begin="00:03.000" end="00:04.000">Whole line</p>`,
		);
		expect(lyric.lyricLines.map((line) => line.isLineSynced)).toEqual([
			true,
			true,
		]);
	});

	it("reads a bare line next to timed words as a timed word", () => {
		const lyric = open(wordLine + bareLine);
		expect(lyric.lyricLines.map((line) => line.isLineSynced)).toEqual([
			false,
			false,
		]);
		expect(lyric.lyricLines[1].words[0]).toMatchObject({
			word: "Bitch",
			startTime: 2000,
			endTime: 3000,
		});
	});
});
