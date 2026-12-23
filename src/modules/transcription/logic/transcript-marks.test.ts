import { describe, expect, it } from "vitest";
import { type HeaderLegend, parseHeader } from "./singers";
import { HUES, hueOf, markLine } from "./transcript-marks";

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

	it("tints no names in a header that can't be read", () => {
		const header = "[Verse 1: 重音テト, 初音ミク, 重音テト & 初音ミク]";
		const marks = markLine(header, parseHeader(header));
		expect(marks.some(({ kind }) => kind === "name")).toBe(false);
	});

	it("does not treat a row that isn't a header as one", () => {
		expect(markLine("Verse 1: A", null)).toEqual([]);
	});
});

/** What a lyric line tints: the text, and who sings it. */
const tints = (line: string, header: string) =>
	markLine(line, parseHeader(header), (name) => "ABC".indexOf(name))
		.filter(({ kind }) => kind === "tint")
		.map(({ from, to, names }) => [line.slice(from, to), names]);

describe("tinting a lyric line by its section", () => {
	const three = "[Verse: A, <i>B</i>, <b>C</b>]";

	it("tints each look with the singer written in it", () => {
		expect(tints("plain", three)).toEqual([["plain", ["A"]]]);
		expect(tints("<i>slanted</i>", three)).toEqual([["slanted", ["B"]]]);
		expect(tints("<b>heavy</b>", three)).toEqual([["heavy", ["C"]]]);
	});

	it("tints a line that several sing a segment at a time", () => {
		expect(tints("one <i>two</i> <b>three</b>", three)).toEqual([
			["one", ["A"]],
			["two", ["B"]],
			["three", ["C"]],
		]);
		// A line sung by one who stays in the same look has just the one segment.
		expect(tints("<i>one</i> <i>two</i>", three)).toEqual([
			["one", ["B"]],
			["two", ["B"]],
		]);
	});

	it("leaves out the spaces and punctuation around a segment", () => {
		expect(tints("(<b>oh</b>), ", three)).toEqual([["oh", ["C"]]]);
		expect(tints("<b>...</b>", three)).toEqual([]);
	});

	it("tints a group that sings together with all of its names", () => {
		expect(
			tints("<b>together</b>", "[Verse: A, <i>B</i>, <b>A & B</b>]"),
		).toEqual([["together", ["A", "B"]]]);
	});

	it("tints nothing in a section with one voice, or one that can't be read", () => {
		expect(tints("plain", "[Verse: A]")).toEqual([]);
		expect(tints("plain", "[Verse]")).toEqual([]);
		expect(tints("plain", "[Verse: A, B]")).toEqual([]);
		expect(markLine("plain", null)).toEqual([]);
	});

	it("says nothing for a look the header doesn't name", () => {
		expect(tints("<b>heavy</b>", "[Verse: A, <i>B</i>]")).toEqual([]);
	});
});

describe("hueOf", () => {
	it("gives each singer a stable colour and starts over after the last", () => {
		expect(hueOf(0)).toBe(0);
		expect(hueOf(HUES)).toBe(0);
		expect(hueOf(HUES + 2)).toBe(2);
	});
});
