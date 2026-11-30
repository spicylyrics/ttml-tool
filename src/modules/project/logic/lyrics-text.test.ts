import { describe, expect, it } from "vitest";
import {
	type LyricLine,
	newLyricLine,
	newLyricWord,
	type TTMLLyric,
} from "$/types/ttml";
import {
	LYRICS_TEXT_STYLES,
	type LyricsTextOptions,
	lyricsToText,
	styleOf,
} from "./lyrics-text";

const line = (
	syllables: string[],
	extra: Partial<LyricLine> = {},
): LyricLine => ({
	...newLyricLine(),
	words: syllables.map((word) => ({ ...newLyricWord(), word })),
	...extra,
});

const lyrics = (lyricLines: LyricLine[]): TTMLLyric =>
	({
		lyricLines,
		metadata: [],
		sections: [
			{ id: "v1", label: "[Verse 1: Singer]", category: "verse", ordinal: 1 },
			{ id: "c1", label: "[Chorus]", category: "chorus" },
			{ id: "c2", label: "[Chorus]", category: "chorus" },
		],
	}) as TTMLLyric;

const SONG = lyrics([
	line(["Hel", "lo ", "beau", "ti", "ful ", "world"], {
		sectionId: "v1",
		translatedLyric: "Ciao mondo",
	}),
	line(["Sec", "ond ", "line"], { sectionId: "v1" }),
	line(["Sing ", "a", "long"], { sectionId: "c1" }),
	line(["Sing ", "a", "long"], { sectionId: "c2" }),
	line(["Un", "sec", "tioned"]),
]);

const genius = LYRICS_TEXT_STYLES.genius;

describe("lyrics as text", () => {
	it("writes Genius headers, blank rows between sections and whole words", () => {
		expect(lyricsToText(SONG, genius)).toBe(
			[
				"[Verse 1: Singer]",
				"Hello beautiful world",
				"Second line",
				"",
				"[Chorus]",
				"Sing along",
				"",
				"[Chorus]",
				"Sing along",
				"",
				"Unsectioned",
			].join("\n"),
		);
	});

	it("leaves headers and gaps out when asked", () => {
		expect(
			lyricsToText(SONG, { ...LYRICS_TEXT_STYLES.plain, sectionGaps: false }),
		).toBe(
			[
				"Hello beautiful world",
				"Second line",
				"Sing along",
				"Sing along",
				"Unsectioned",
			].join("\n"),
		);
	});

	it("replaces lines with their translation, keeping lines without one", () => {
		const translated = { ...genius, lines: "translation" as const };
		expect(lyricsToText(SONG, translated).split("\n").slice(0, 3)).toEqual([
			"[Verse 1: Singer]",
			"Ciao mondo",
			"Second line",
		]);
		expect(
			lyricsToText(SONG, { ...translated, keepOriginal: true })
				.split("\n")
				.slice(0, 4),
		).toEqual([
			"[Verse 1: Singer]",
			"Hello beautiful world",
			"Ciao mondo",
			"Second line",
		]);
	});

	const withBackground = lyrics([
		line(["Oh ", "yeah"], { sectionId: "c1", isBG: true }),
		line(["Main ", "line"], { sectionId: "c1" }),
		line(["ooh"], { sectionId: "c1", isBG: true, translatedLyric: "uh" }),
		line(["(Al", "ready)"], { sectionId: "c1", isBG: true }),
		line(["Next"], { sectionId: "c2", isDuet: true }),
		line(["  "], { sectionId: "c2" }),
		line(["echo"], { sectionId: "c2", isBG: true, isDuet: true }),
	]);

	it.each<[LyricsTextOptions["background"], string[]]>([
		[
			"inline",
			[
				"[Chorus]",
				"(Oh yeah)",
				"Main line (ooh) (Already)",
				"",
				"[Chorus]",
				"Next (echo)",
			],
		],
		[
			"ownLine",
			[
				"[Chorus]",
				"(Oh yeah)",
				"Main line",
				"(ooh)",
				"(Already)",
				"",
				"[Chorus]",
				"Next",
				"(echo)",
			],
		],
		["omit", ["[Chorus]", "Main line", "", "[Chorus]", "Next"]],
	])("places background vocals %s", (background, expected) => {
		expect(lyricsToText(withBackground, { ...genius, background })).toBe(
			expected.join("\n"),
		);
	});

	it("translates background vocals in place", () => {
		expect(
			lyricsToText(withBackground, { ...genius, lines: "translation" }).split(
				"\n",
			)[2],
		).toBe("Main line (uh) (Already)");
	});

	it("marks duet lines bold and background vocals italic", () => {
		expect(lyricsToText(withBackground, { ...genius, voiceTags: true })).toBe(
			[
				"[Chorus]",
				"<i>(Oh yeah)</i>",
				"Main line <i>(ooh)</i> <i>(Already)</i>",
				"",
				"[Chorus]",
				"<b>Next</b> <b><i>(echo)</i></b>",
			].join("\n"),
		);
	});

	it("names the style the options match", () => {
		expect(styleOf(LYRICS_TEXT_STYLES.plain)).toBe("plain");
		expect(styleOf(genius)).toBe("genius");
		expect(styleOf({ ...genius, sectionGaps: false })).toBeNull();
		expect(styleOf({ ...genius, lines: "translation" })).toBe("genius");
	});
});
