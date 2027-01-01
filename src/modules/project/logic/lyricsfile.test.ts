// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { trackFromLyricsfile } from "$/modules/lyrics-import/logic/online-sources";
import {
	type LyricLine,
	newLyricLine,
	newLyricWord,
	type TTMLLyric,
} from "$/types/ttml";
import { parseLyricFile } from "./lyric-file-open";
import { looksLikeLyricsfile, stringifyLyricsfile } from "./lyricsfile";

// The QRC, YRC and LYS parsers are WASM that is not initialized in tests.
vi.mock("@applemusic-like-lyrics/lyric", () => ({
	parseEslrc: () => [],
	parseLys: () => [],
	parseQrc: () => [],
	parseYrc: () => [],
}));

const HEAD = `version: '1.0'
metadata:
  title: Song
  artist: Someone
  album: Record
  duration_ms: 20000
  instrumental: false
`;

const WORDS = `${HEAD}lines:
- text: It's la-la
  start_ms: 330
  end_ms: 2720
  words:
  - text: 'It''s '
    start_ms: 330
  - text: la-
    start_ms: 900
  - text: la
    start_ms: 1400
- text: Von (on the beat)
  start_ms: 3000
  end_ms: 5000
  words:
  - text: 'Von '
    start_ms: 3000
  - text: '(on '
    start_ms: 3500
  - text: 'the '
    start_ms: 4000
  - text: beat)
    start_ms: 4500
plain: |-
  It's la-la

  Von (on the beat)
`;

function open(text: string): TTMLLyric {
	const parsed = parseLyricFile(text, "yaml");
	if (parsed.kind !== "ok") throw new Error(parsed.kind);
	return parsed.lyric;
}

const words = (line: LyricLine) =>
	line.words
		.filter((word) => word.word.trim())
		.map((word) => [word.word, word.startTime, word.endTime]);
const text = (line: LyricLine) => line.words.map((word) => word.word).join("");
const summary = (lyric: TTMLLyric) =>
	lyric.lyricLines.map((line) => ({
		text: text(line),
		words: words(line),
		isBG: line.isBG,
		lineSynced: !!line.isLineSynced,
		time: [line.startTime, line.endTime],
	}));

function makeLine(
	parts: [string, number, number][],
	patch: Partial<LyricLine> = {},
): LyricLine {
	const timed = parts.filter(([, , end]) => end > 0);
	return {
		...newLyricLine(),
		words: parts.map(([word, startTime, endTime]) => ({
			...newLyricWord(),
			word,
			startTime,
			endTime,
		})),
		startTime: timed[0]?.[1] ?? 0,
		endTime: timed[timed.length - 1]?.[2] ?? 0,
		...patch,
	};
}

describe("opening a Lyricsfile", () => {
	it("reads words, syllables and song details", () => {
		const lyric = open(WORDS);
		expect(lyric.metadata).toEqual([
			{ key: "musicName", value: ["Song"] },
			{ key: "artists", value: ["Someone"] },
			{ key: "album", value: ["Record"] },
		]);
		const [line] = lyric.lyricLines;
		expect(line.words.map((word) => word.word)).toEqual([
			"It's",
			" ",
			"la-",
			"la",
		]);
		expect(words(line)).toEqual([
			["It's", 330, 900],
			["la-", 900, 1400],
			["la", 1400, 2720],
		]);
		expect([line.startTime, line.endTime]).toEqual([330, 2720]);
	});

	it("makes timed words in parentheses at the end a background line", () => {
		const [, main, background] = open(WORDS).lyricLines;
		expect(text(main)).toBe("Von");
		expect(main.isBG).toBe(false);
		expect(main.endTime).toBe(3500);
		expect(text(background)).toBe("on the beat");
		expect(background.isBG).toBe(true);
		expect([background.startTime, background.endTime]).toEqual([3500, 5000]);
	});

	it("makes a whole line, or words in the middle, background too", () => {
		const lyric = open(`${HEAD}lines:
- text: (Banger)
  start_ms: 0
  end_ms: 1000
  words:
  - text: (Banger)
    start_ms: 0
- text: spot (huh), she
  start_ms: 1000
  end_ms: 2000
  words:
  - text: 'spot '
    start_ms: 1000
  - text: '(huh), '
    start_ms: 1200
  - text: she
    start_ms: 1500
`);
		expect(lyric.lyricLines.map((line) => [text(line), line.isBG])).toEqual([
			["Banger", true],
			["spot, she", false],
			["huh", true],
		]);
		const [, main, background] = lyric.lyricLines;
		expect([main.startTime, main.endTime]).toEqual([1000, 2000]);
		expect([background.startTime, background.endTime]).toEqual([1200, 1500]);
	});

	it("keeps parentheses in line-synced lines and inside words", () => {
		const lyric = open(`${HEAD}lines:
- text: (Banger)
  start_ms: 0
  end_ms: 1000
- text: Von (on the beat)
  start_ms: 500
  end_ms: 2000
- text: word(s) (open
  start_ms: 2000
  end_ms: 3000
  words:
  - text: 'word(s) '
    start_ms: 2000
  - text: (open
    start_ms: 2500
`);
		expect(lyric.lyricLines.map((line) => [text(line), line.isBG])).toEqual([
			["(Banger)", false],
			["Von (on the beat)", false],
			["word(s) (open", false],
		]);
	});

	it("reads lines without words as line-synced and fills missing ends", () => {
		const lyric = open(`${HEAD}lines:
- text: First
  start_ms: 1000
- text: Last
  start_ms: 15000
`);
		expect(summary(lyric)).toMatchObject([
			{ text: "First", lineSynced: true, time: [1000, 15000] },
			{ text: "Last", lineSynced: true, time: [15000, 20000] },
		]);
	});

	it("reads plain lyrics with their section headers", () => {
		const lyric = open(`${HEAD}plain: |
  [Verse 1]
  One

  Two
`);
		expect(lyric.lyricLines.map(text)).toEqual(["One", "Two"]);
		expect(lyric.lyricLines[0].geniusHeader).toBe("[Verse 1]");
		expect(lyric.lyricLines[0].endTime).toBe(0);
	});

	it("keeps unquoted words that YAML would read as other values", () => {
		const lyric = open(`${HEAD}lines:
- text: 007 null
  start_ms: 0
  end_ms: 900
  words:
  - text: 007
    start_ms: 0
  - text: null
    start_ms: 500
`);
		expect(text(lyric.lyricLines[0])).toBe("007 null");
	});

	it("refuses other versions, other YAML and broken files", () => {
		expect(parseLyricFile(WORDS.replace("1.0", "2.0"), "yaml").kind).toBe(
			"unsupported",
		);
		expect(parseLyricFile("name: build\non: push\n", "yml").kind).toBe("empty");
		expect(parseLyricFile("lines: [", "yaml").kind).toBe("empty");
		expect(parseLyricFile("", "yaml").kind).toBe("empty");
		expect(parseLyricFile(HEAD.replace("false", "true"), "yaml").kind).toBe(
			"empty",
		);
	});
});

describe("exporting a Lyricsfile", () => {
	it("writes the same file LRCLIB does", () => {
		// Compared as data: which quotes a word gets doesn't matter.
		expect(parse(stringifyLyricsfile(open(WORDS), 20000))).toEqual(
			parse(WORDS.replace("\n\n  Von", "\n  Von")),
		);
	});

	it("keeps gaps, background vocals and line timing through a round trip", () => {
		const lyric: TTMLLyric = {
			metadata: [],
			lyricLines: [
				makeLine([
					["No", 0, 400],
					[" ", 0, 0],
					["yes", 700, 1000],
				]),
				makeLine(
					[
						["ooh", 800, 1200],
						[" ", 0, 0],
						["ah", 1200, 1500],
					],
					{ isBG: true },
				),
				makeLine([
					["long", 2000, 3000],
					["er", 3000, 4000],
				]),
				// Starts before the main line's last word, so it can't share its line.
				makeLine([["hey", 2500, 3500]], { isBG: true }),
				makeLine([["Whole line", 5000, 6000]], { isLineSynced: true }),
			],
		};
		const file = stringifyLyricsfile(lyric);
		expect(file).toContain("text: No yes (ooh ah)");
		// YAML 1.1 readers take a bare no or yes as a boolean.
		expect(file).toContain("text: 'yes '");
		expect(summary(open(file))).toEqual(summary(lyric));
	});

	it("keeps untimed lyrics as plain text only", () => {
		const file = stringifyLyricsfile({
			metadata: [],
			lyricLines: [makeLine([["Hello", 0, 0]])],
		});
		expect(file).not.toContain("lines:");
		expect(open(file).lyricLines.map(text)).toEqual(["Hello"]);
	});
});

describe("pasting a Lyricsfile", () => {
	it("tells it from lyrics", () => {
		expect(looksLikeLyricsfile(WORDS)).toBe(true);
		expect(looksLikeLyricsfile("version: one\nof these lyrics")).toBe(false);
	});

	it("gives the text to edit and the timing to import", () => {
		expect(trackFromLyricsfile(WORDS)).toMatchObject({
			name: "Song",
			artist: "Someone",
			lyrics: "It's la-la\n\nVon (on the beat)",
			timed: { ext: "yaml", sync: "word" },
		});
		expect(trackFromLyricsfile("Hello\nworld")).toBeNull();
	});
});
