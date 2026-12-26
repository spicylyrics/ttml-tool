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
	resolveOptions,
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
				"[Verse: Singer]",
				"Hello beautiful world",
				"Second line",
				"",
				"[Chorus]",
				"Sing along",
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
			"[Verse: Singer]",
			"Ciao mondo",
			"Second line",
		]);
		expect(
			lyricsToText(SONG, { ...translated, keepOriginal: true })
				.split("\n")
				.slice(0, 4),
		).toEqual([
			"[Verse: Singer]",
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
				"Main line (Ooh) (Already)",
				"<i>Next</i> <i>(Echo)</i>",
			],
		],
		[
			"ownLine",
			[
				"[Chorus]",
				"(Oh yeah)",
				"Main line",
				"(Ooh)",
				"(Already)",
				"<i>Next</i>",
				"<i>(Echo)</i>",
			],
		],
		["omit", ["[Chorus]", "Main line", "<i>Next</i>"]],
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
		).toBe("Main line (Uh) (Already)");
	});

	const sung = (text: string, agent?: string) =>
		line([text], { sectionId: "c1", isDuet: !!agent, agent });

	it("marks the other singers in the order they come in", () => {
		const song = lyrics([
			sung("one"),
			sung("two", "v2"),
			sung("three", "v3"),
			sung("four", "v4"),
			line(["ooh"], { sectionId: "c1", isBG: true, isDuet: true }),
		]);
		expect(lyricsToText(song, genius).split("\n")).toEqual([
			"[Chorus]",
			"One",
			"<i>Two</i>",
			"<b>Three</b>",
			"<i><b>Four</b></i> <i><b>(Ooh)</b></i>",
		]);
	});

	it("leaves a section with one singer unmarked", () => {
		expect(lyricsToText(lyrics([sung("solo", "v2")]), genius)).toBe(
			"[Chorus]\nSolo",
		);
	});

	it("leaves plain text as typed", () => {
		const song = lyrics([line(["don’t stop!!"])]);
		expect(lyricsToText(song, LYRICS_TEXT_STYLES.plain)).toBe("don’t stop!!");
		expect(lyricsToText(song, genius)).toBe("Don't stop!");
	});

	it("names the style the options match", () => {
		expect(styleOf(LYRICS_TEXT_STYLES.plain)).toBe("plain");
		expect(styleOf(genius)).toBe("genius");
		expect(styleOf({ ...genius, sectionGaps: false })).toBeNull();
		expect(styleOf({ ...genius, lines: "translation" })).toBe("genius");
	});

	it("moves a saved Genius style on to the guide rules", () => {
		const { geniusRules: _, ...saved } = { ...genius, voiceTags: false };
		expect(resolveOptions(saved)).toEqual(genius);
		const { geniusRules: __, ...plain } = LYRICS_TEXT_STYLES.plain;
		expect(resolveOptions(plain)).toEqual(LYRICS_TEXT_STYLES.plain);
		expect(resolveOptions({ ...genius, geniusRules: false }).geniusRules).toBe(
			false,
		);
	});
});
