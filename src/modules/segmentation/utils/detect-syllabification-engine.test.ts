import { describe, expect, it } from "vitest";
import type { LyricLine } from "$/types/ttml";
import {
	detectSyllabificationEngine,
	matchesSavedSyllabificationEngine,
} from "./detect-syllabification-engine";

const lyrics = (text: string) =>
	[
		{
			// Each word keeps its trailing space, as in the editor.
			words: text.split(/(?<=\s)/).map((word) => ({ word })),
		},
	] as LyricLine[];

describe("detectSyllabificationEngine", () => {
	it("uses script detection for Japanese, Cyrillic, and Han lyrics", () => {
		expect(detectSyllabificationEngine(lyrics("これは日本語の歌詞です"))).toBe(
			"japanese",
		);
		expect(detectSyllabificationEngine(lyrics("это русские слова песни"))).toBe(
			"syllabify",
		);
		expect(detectSyllabificationEngine(lyrics("這是一首中文歌曲"))).toBe(
			"basic",
		);
	});

	it("uses language identification for sufficiently long Latin lyrics", () => {
		expect(
			detectSyllabificationEngine(
				lyrics(
					"This is a simple English lyric with enough text to detect its language.",
				),
			),
		).toBe("prosodic");
		expect(
			detectSyllabificationEngine(
				lyrics(
					"To jest prosty polski tekst piosenki zawierający wystarczająco dużo słów do rozpoznania języka.",
				),
			),
		).toBe("hyphenation-pl");
	});

	it("reads an already split song as whole words", () => {
		// Syllables as the editor stores them: only a word's last syllable
		// carries the trailing space. Read as "E very me lo dy", franc took
		// these lines for Dutch.
		const splitLine = (syllables: string[][]) =>
			({
				words: syllables.flatMap((word) =>
					word.map((syllable, index) => ({
						word: index === word.length - 1 ? `${syllable} ` : syllable,
					})),
				),
			}) as LyricLine;
		const song = [
			splitLine([
				["We"],
				["were"],
				["dan", "cing"],
				["in"],
				["the"],
				["mid", "dle"],
				["of"],
				["the"],
				["sum", "mer"],
			]),
			splitLine([
				["E", "very"],
				["me", "lo", "dy"],
				["re", "minds"],
				["me"],
				["of"],
				["you"],
			]),
		];

		expect(detectSyllabificationEngine(song)).toBe("prosodic");
	});

	it("does not guess when there are no lyrics", () => {
		expect(detectSyllabificationEngine([])).toBeUndefined();
	});

	it("only auto-applies when the suggestion matches the saved engine", () => {
		const japaneseLyrics = lyrics("これは日本語の歌詞です");

		expect(matchesSavedSyllabificationEngine(japaneseLyrics, "japanese")).toBe(
			true,
		);
		expect(matchesSavedSyllabificationEngine(japaneseLyrics, "prosodic")).toBe(
			false,
		);
		expect(matchesSavedSyllabificationEngine([], "prosodic")).toBe(false);
	});
});
