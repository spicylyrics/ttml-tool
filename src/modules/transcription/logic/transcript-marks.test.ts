import { describe, expect, it } from "vitest";
import { type HeaderLegend, parseHeader } from "./singers";
import {
	HUES,
	hueOf,
	lineSingers,
	looksOf,
	markLine,
} from "./transcript-marks";

/** The text each mark covers, to read a test at a glance. */
const covered = (line: string, legend?: HeaderLegend | null) =>
	markLine(line, legend).map(({ from, to, kind }) => [
		kind,
		line.slice(from, to),
	]);

describe("markLine", () => {
	it("styles what the tags wrap and dims the tags", () => {
		expect(covered("a <i>b</i> <b>c</b> <i><b>d</b></i>")).toEqual(
			expect.arrayContaining([
				["tag", "<i>"],
				["italic", "b"],
				["tag", "</i>"],
				["tag", "<b>"],
				["bold", "c"],
				["boldItalic", "d"],
			]),
		);
	});

	it("leaves a line without tags alone", () => {
		expect(markLine("plain words")).toEqual([]);
	});

	it("marks the brackets, the type and each singer in a header", () => {
		const header = "[Verse 1: 重音テト & <i>初音ミク</i>]";
		const legend = parseHeader(header);
		const marks = markLine(header, legend, (name) =>
			name === "重音テト" ? 0 : 1,
		);
		expect(marks.filter(({ kind }) => kind === "bracket")).toHaveLength(2);
		expect(
			marks
				.filter(({ kind }) => kind === "type" || kind === "name")
				.map(({ from, to, kind, singer }) => [
					kind,
					header.slice(from, to),
					singer,
				]),
		).toEqual([
			["type", "Verse 1", undefined],
			["name", "重音テト", 0],
			["name", "初音ミク", 1],
		]);
	});

	it("marks a header with only a type, and one indented by spaces", () => {
		expect(covered("[Chorus]", parseHeader("[Chorus]"))).toEqual(
			expect.arrayContaining([["type", "Chorus"]]),
		);
		expect(covered("  [Chorus: A]", parseHeader("[Chorus: A]"))).toEqual(
			expect.arrayContaining([
				["type", "Chorus"],
				["name", "A"],
			]),
		);
	});

	it("flags the legend of a header that can't be read, with no names coloured", () => {
		const header = "[Verse 1: 重音テト, 初音ミク, 重音テト & 初音ミク]";
		const marks = markLine(header, parseHeader(header));
		expect(marks.some(({ kind }) => kind === "name")).toBe(false);
		expect(
			marks
				.filter(({ kind }) => kind === "notReadable")
				.map(({ from, to }) => header.slice(from, to)),
		).toEqual([" 重音テト, 初音ミク, 重音テト & 初音ミク"]);
	});

	it("does not treat a row that isn't a header as one", () => {
		expect(markLine("Verse 1: A", null)).toEqual([]);
	});
});

describe("lineSingers", () => {
	const legend = parseHeader("[Verse: A & <i>B</i> & <b>C</b>]");
	const both = parseHeader("[Verse: A, <i>B</i>, <b>A & B</b>]");

	it("tells whose line it is by its formatting", () => {
		const names = (line: string) => lineSingers(legend, line)?.names;
		expect(names("plain")).toEqual(["A"]);
		expect(names("<i>slanted</i>")).toEqual(["B"]);
		expect(names("<b>heavy</b>")).toEqual(["C"]);
		// Punctuation left outside the tags doesn't change whose line it is.
		expect(names("<i>slanted</i>,")).toEqual(["B"]);
		expect(names("(<b>heavy</b>)")).toEqual(["C"]);
		expect(lineSingers(legend, "<i>slanted</i>,")?.mixed).toBe(false);
	});

	it("gives a unison line all of its names", () => {
		expect(lineSingers(both, "<b>together</b>")).toEqual({
			names: ["A", "B"],
			mixed: false,
		});
	});

	it("names every look of a line written in several", () => {
		expect(lineSingers(legend, "one <i>two</i>")).toEqual({
			names: ["A", "B"],
			mixed: true,
		});
		expect(lineSingers(legend, "<i>one</i> <b>two</b>")?.mixed).toBe(true);
	});

	it("says nothing for headers, blank rows and unreadable legends", () => {
		expect(lineSingers(legend, "[Chorus]")).toBeUndefined();
		expect(lineSingers(legend, "  ")).toBeUndefined();
		expect(lineSingers(parseHeader("[Verse: A, B]"), "plain")).toBeUndefined();
		expect(lineSingers(null, "plain")).toBeUndefined();
	});
});

describe("looksOf", () => {
	it("goes by letters and digits, falling back to anything else", () => {
		expect(looksOf("<i>a</i>, b")).toEqual([1, 0]);
		expect(looksOf("<i>a</i>,")).toEqual([1]);
		expect(looksOf("<b>...</b> a")).toEqual([0]);
		expect(looksOf("<b>...</b>")).toEqual([2]);
		expect(looksOf("")).toEqual([]);
	});
});

describe("hueOf", () => {
	it("gives each singer a stable colour and starts over after the last", () => {
		expect(hueOf(0)).toBe(0);
		expect(hueOf(HUES)).toBe(0);
		expect(hueOf(HUES + 2)).toBe(2);
	});
});
