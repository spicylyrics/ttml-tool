import { describe, expect, it } from "vitest";
import { type LyricLine, newLyricLine, newLyricWord } from "$/types/ttml";
import { extendWordSelection } from "./word-selection";

const line = (...words: string[]): LyricLine => ({
	...newLyricLine(),
	words: words.map((word) => ({ ...newLyricWord(), word })),
});

describe("extendWordSelection", () => {
	const song = line("so", " ", "beau", "ti", "ful");
	const ids = song.words.map((word) => word.id);

	it("selects from the cursor to the clicked word, cursor first", () => {
		expect(extendWordSelection(song, new Set([ids[2]]), ids[4])).toEqual([
			ids[2],
			ids[3],
			ids[4],
		]);
	});

	it("works backwards and keeps the gap between words", () => {
		expect(extendWordSelection(song, new Set([ids[2]]), ids[0])).toEqual([
			ids[2],
			ids[0],
			ids[1],
		]);
	});

	it("re-ranges from the same cursor on a second Shift+click", () => {
		const first = extendWordSelection(song, new Set([ids[2]]), ids[4]);
		expect(extendWordSelection(song, new Set(first), ids[3])).toEqual([
			ids[2],
			ids[3],
		]);
	});

	it("falls back to a plain click when the cursor is on another line", () => {
		const other = line("hey");
		expect(
			extendWordSelection(song, new Set([other.words[0].id]), ids[4]),
		).toBeNull();
		expect(extendWordSelection(song, new Set(), ids[4])).toBeNull();
	});
});
