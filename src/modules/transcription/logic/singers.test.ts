import { describe, expect, it } from "vitest";
import {
	assignSinger,
	discoverSingers,
	isCombo,
	makePlain,
	parseHeader,
	readLegend,
	sectionVoices,
} from "./singers";
import { findProblems } from "./transcript-checks";

const A = { name: "A", roman: "" };
const B = { name: "B", roman: "" };
const SINGERS = [A, B];

/** Gives the rows from `first` to `last` (0-based) to a singer. */
function give(
	text: string,
	first: number,
	last: number,
	singer: typeof A,
	options: Parameters<typeof assignSinger>[4] = {},
) {
	const rows = text.split("\n");
	const offset = (row: number) =>
		rows.slice(0, row).reduce((n, line) => n + line.length + 1, 0);
	const result = assignSinger(
		text,
		offset(first),
		offset(last) + rows[last].length,
		singer,
		{ singers: SINGERS, ...options },
	);
	if (typeof result === "string") throw new Error(result);
	return result;
}

describe("assignSinger", () => {
	it("names the section, the first voice plain and the next italic", () => {
		const one = give("[Verse 1]\none\ntwo", 1, 2, A).text;
		expect(one).toBe("[Verse 1: A]\none\ntwo");
		expect(give(one, 2, 2, B).text).toBe(
			"[Verse 1: A & <i>B</i>]\none\n<i>two</i>",
		);
	});

	it("gives the first singer of a section the lines nobody has", () => {
		// The plain voice is always named, whichever line was clicked first.
		const first = give("[Verse]\none\ntwo", 2, 2, A).text;
		expect(first).toBe("[Verse: A]\none\ntwo");
		expect(give(first, 1, 1, B).text).toBe(
			"[Verse: A & <i>B</i>]\n<i>one</i>\ntwo",
		);
	});

	it("never leaves a header with the plain voice unnamed", () => {
		for (const text of ["[Verse]\none\ntwo\nthree", "[Verse 1]\none"]) {
			const result = give(text, 1, 1, B).text;
			expect(readLegend(result.split("\n")[0]).get(0)).toEqual(["B"]);
		}
	});

	it("keeps each voice's look when somebody else is added", () => {
		// B is plain and A italic; giving a line to B or a third must not swap them.
		const text = "[Verse: B & <i>A</i>]\none\n<i>two</i>\nthree";
		expect(give(text, 3, 3, B).text).toBe(text);
		const three = { name: "C", roman: "" };
		expect(give(text, 3, 3, three, { singers: [A, B, three] }).text).toBe(
			"[Verse: B, <i>A</i> & <b>C</b>]\none\n<i>two</i>\n<b>three</b>",
		);
	});

	it("takes every selected row whole, even from the middle of a line", () => {
		const text = "[Verse: A]\nhold on\ntight now\nlet go";
		const result = assignSinger(
			text,
			text.indexOf("on"),
			text.indexOf("now"),
			B,
			{ singers: SINGERS },
		);
		if (typeof result === "string") throw new Error(result);
		expect(result.text).toBe(
			"[Verse: A & <i>B</i>]\n<i>hold on</i>\n<i>tight now</i>\nlet go",
		);
	});

	it("makes another singer the plain voice", () => {
		const text = "[Verse: A & <i>B</i>]\none\n<i>two</i>";
		const result = makePlain(text, text.indexOf("two"), "B", {
			singers: SINGERS,
		});
		expect(result).toMatchObject({
			text: "[Verse: B & <i>A</i>]\n<i>one</i>\ntwo",
		});
		// Plain is already theirs: nothing changes.
		expect(makePlain(text, 0, "A", { singers: SINGERS })).toMatchObject({
			text,
		});
		expect(makePlain("[Verse]\none", 0, "A")).toMatchObject({
			text: "[Verse]\none",
		});
	});

	it("lists the voices of the section under the cursor", () => {
		const text = "[Verse: A & <i>B</i>]\none\n\n[Chorus: B]\ntwo";
		expect(sectionVoices(text, text.indexOf("one"), SINGERS)).toEqual([
			{ style: 0, names: ["A"] },
			{ style: 1, names: ["B"] },
		]);
		expect(sectionVoices(text, text.indexOf("two"), SINGERS)).toEqual([
			{ style: 0, names: ["B"] },
		]);
		expect(sectionVoices("one", 0)).toEqual([]);
	});

	it("writes unison for a singer added to a line", () => {
		const base = "[Chorus: A & <i>B</i>]\none\n<i>two</i>\nthree";
		expect(give(base, 3, 3, B, { add: true }).text).toBe(
			// Once a group sings together only commas separate what is left.
			"[Chorus: A, <i>B</i>, <b>A & B</b>]\none\n<i>two</i>\n<b>three</b>",
		);
	});

	it("writes a list of singers with & before the last one", () => {
		const base = "[Chorus: A]\none\ntwo\nthree";
		const C = { name: "C", roman: "" };
		const singers = [A, B, C];
		const two = give(base, 2, 2, B, { singers }).text;
		expect(two.split("\n")[0]).toBe("[Chorus: A & <i>B</i>]");
		expect(give(two, 3, 3, C, { singers }).text.split("\n")[0]).toBe(
			"[Chorus: A, <i>B</i> & <b>C</b>]",
		);
	});

	it("orders names sung together like the song's list", () => {
		expect(give("[Verse: B]\none", 1, 1, A, { add: true }).text).toBe(
			"[Verse: A & B]\none",
		);
	});

	it("styles each section on its own", () => {
		const text = "[Verse: A]\none\n\n[Chorus: B & <i>A</i>]\ntwo\n<i>three</i>";
		expect(give(text, 1, 1, B).text).toBe(
			"[Verse: B]\none\n\n[Chorus: B & <i>A</i>]\ntwo\n<i>three</i>",
		);
	});

	it("handles part of a line", () => {
		const text = "[Verse: A]\nhold on (Yeah)";
		const from = text.indexOf("(");
		const result = assignSinger(text, from, text.length, B, {
			singers: SINGERS,
		});
		expect(result).toMatchObject({
			text: "[Verse: A & <i>B</i>]\nhold on <i>(Yeah)</i>",
		});
	});

	it("drops the names past four voices", () => {
		const names = ["A", "B", "C", "D", "E"].map((name) => ({
			name,
			roman: "",
		}));
		let text = "[Outro]\n1\n2\n3\n4\n5";
		let tooMany = false;
		names.forEach((singer, i) => {
			const result = give(text, i + 1, i + 1, singer, { singers: names });
			text = result.text;
			tooMany = result.tooMany;
		});
		expect(tooMany).toBe(true);
		expect(text).toBe("[Outro]\n1\n2\n3\n4\n5");
	});

	it("uses the romanized name in a romanized text", () => {
		const singer = { name: "歌手", roman: "Kashu" };
		expect(
			give("[Verse]\nuta", 1, 1, singer, { singers: [singer], kind: "roman" })
				.text,
		).toBe("[Verse: Kashu]\nuta");
	});

	it("says when there is no header or nothing to give", () => {
		expect(assignSinger("one", 0, 0, A)).toBe("noHeader");
		expect(assignSinger("[Verse]\n", 8, 8, A)).toBe("nothing");
	});

	it("leaves the cursor beside the same letter", () => {
		const text = "[Verse]\none two";
		const cursor = text.indexOf("two");
		const result = assignSinger(text, cursor, cursor, A);
		if (typeof result === "string") throw new Error(result);
		expect(result.text.slice(result.anchor)).toBe("two");
	});
});

describe("readLegend", () => {
	it("reads names by their formatting, keeping known names whole", () => {
		expect(
			readLegend("[Verse 2: Tyler, The Creator & <i>B</i>]", [
				"Tyler, The Creator",
			]),
		).toEqual(
			new Map([
				[0, ["Tyler, The Creator"]],
				[1, ["B"]],
			]),
		);
	});
});

// The header of an import that came in with its singers named but without the
// formatting that tells their groups apart.
const IMPORTED = "[Verse 1: 重音テト, 初音ミク, 重音テト & 初音ミク]";
const TETO = { name: "重音テト", roman: "" };
const MIKU = { name: "初音ミク", roman: "" };

describe("parseHeader", () => {
	it("reads groups by look, with & joining a group", () => {
		const legend = parseHeader("[Verse 1: A, <i>B</i> & <b>A & B</b>]");
		expect(legend?.valid).toBe(true);
		expect(legend?.type).toBe("Verse 1");
		expect(legend?.voices.map(({ style, names }) => [style, names])).toEqual([
			[0, ["A"]],
			[1, ["B"]],
			[2, ["A", "B"]],
		]);
		expect(parseHeader("[Verse: A & B]")?.voices[0].names).toEqual(["A", "B"]);
		expect(parseHeader("[Verse 1]")).toBeNull();
	});

	it("accepts the Japanese names and a header written in any order", () => {
		const legend = parseHeader("[Verse 1: 重音テト & <i>初音ミク</i>]");
		expect(legend?.valid).toBe(true);
		expect(parseHeader("[Verse: <i>B</i> & A]")?.valid).toBe(true);
	});

	it("marks a header that names the same look twice as not valid", () => {
		expect(parseHeader(IMPORTED)?.valid).toBe(false);
		expect(parseHeader("[Verse: A, B]")?.valid).toBe(false);
		expect(parseHeader("[Verse: A, <i>B</i> & C]")?.valid).toBe(false);
		expect(parseHeader("[Verse: <i>A</i> & <i>B</i>]")?.valid).toBe(false);
		expect(parseHeader("[Verse: A & A]")?.valid).toBe(false);
		expect(parseHeader("[Verse: <i>A</i>B]")?.valid).toBe(false);
	});
});

describe("headers that already name singers", () => {
	it("finds the singers of an import, plain voice first", () => {
		const text = "[Verse 1: 重音テト & <i>初音ミク</i>]\nうた\n<i>うた</i>";
		expect(discoverSingers(text)).toEqual([TETO, MIKU]);
		// Names are read once, wherever they come back.
		expect(
			discoverSingers(`${text}\n\n[Chorus: <i>初音ミク</i> & 重音テト]\nうた`),
		).toEqual([TETO, MIKU]);
	});

	it("takes the romanized names from the other texts, section by section", () => {
		const original = "[Verse 1: 重音テト & <i>初音ミク</i>]\nうた";
		const roman = "[Verse 1: Kasane Teto & <i>Hatsune Miku</i>]\nUta";
		expect(discoverSingers(original, [roman, ""])).toEqual([
			{ name: "重音テト", roman: "Kasane Teto" },
			{ name: "初音ミク", roman: "Hatsune Miku" },
		]);
	});

	it("skips the title header and headers that don't read", () => {
		const text = `[米津玄師「Lemon」歌詞]\n\n[Verse 1]\nうた`;
		expect(discoverSingers(text)).toEqual([]);
		// A header that can't say who sings which line still names its singers.
		expect(discoverSingers(`${IMPORTED}\nうた`)).toEqual([TETO, MIKU]);
		// A header with no names, and one that reads, are told apart.
		expect(discoverSingers("[Verse 1]\nうた\n\n[Chorus: A]\nx")).toEqual([
			{ name: "A", roman: "" },
		]);
	});

	it("leaves an odd header untouched instead of gluing a name on", () => {
		const text = `${IMPORTED}\nうた\nうた\nうた\nうた`;
		const at = text.split("\n").slice(0, 3).join("\n").length;
		const singers = [TETO, MIKU];
		expect(assignSinger(text, at, at, MIKU, { singers, kind: "name" })).toBe(
			"badHeader",
		);
		expect(makePlain(text, at, "初音ミク", { singers })).toBe("badHeader");
		expect(sectionVoices(text, at, singers)).toEqual([]);
	});

	it("goes from an import to Alt+2 on a line", () => {
		const text =
			"[Verse 1: 重音テト & <i>初音ミク</i>]\nうた1\n<i>うた2</i>\nうた3";
		const singers = [TETO, MIKU];
		const at = text.indexOf("うた3");
		const result = assignSinger(text, at, at, MIKU, { singers });
		if (typeof result === "string") throw new Error(result);
		expect(result.text).toBe(
			"[Verse 1: 重音テト & <i>初音ミク</i>]\nうた1\n<i>うた2</i>\n<i>うた3</i>",
		);
		// Giving a line to a singer who is already both: unison, no repeated names.
		const both = assignSinger(result.text, at, at, TETO, {
			singers,
			add: true,
		});
		if (typeof both === "string") throw new Error(both);
		expect(both.text.split("\n")[0]).toBe(
			"[Verse 1: 重音テト, <i>初音ミク</i>, <b>重音テト & 初音ミク</b>]",
		);
	});

	it("reads the same singers from findProblems and flags the odd header", () => {
		const kinds = (text: string) =>
			findProblems(text, undefined, { title: false })
				.filter(({ kind }) => kind === "singerHeader")
				.map(({ row, fixed }) => [row, fixed]);
		expect(kinds(`${IMPORTED}\nうた`)).toEqual([[0, ""]]);
		expect(kinds("[Verse 1: 重音テト & <i>初音ミク</i>]\nうた")).toEqual([]);
	});
});

describe("Genius's two ways to list singers", () => {
	it("reads an & between different looks as the list's last separator", () => {
		for (const header of [
			"[Chorus: 初音ミク & <i>重音テト</i>]",
			"[Chorus: 初音ミク, <i>重音テト</i>]",
			"[Chorus: A, <i>B</i> & <b>C</b>]",
			"[Chorus: A, <i>B</i>, <b>C</b>]",
		]) {
			const legend = parseHeader(header);
			expect(legend?.valid, header).toBe(true);
			expect(legend?.voices.every((voice) => voice.names.length === 1)).toBe(
				true,
			);
		}
	});

	it("reads the guide's unison example", () => {
		const legend = parseHeader(
			"[Verse 3: Lil' Kim, <i>Lil' Kim & Mýa</i>, <b>Lil' Kim & Christina Aguilera</b>, <b><i>Lil' Kim & P!nk</i></b>]",
		);
		expect(legend?.valid).toBe(true);
		expect(legend?.voices.map(({ style, names }) => [style, names])).toEqual([
			[0, ["Lil' Kim"]],
			[1, ["Lil' Kim", "Mýa"]],
			[2, ["Lil' Kim", "Christina Aguilera"]],
			[3, ["Lil' Kim", "P!nk"]],
		]);
	});

	it("doesn't take a group of known singers for a singer of its own", () => {
		const known = ["重音テト", "初音ミク", "重音テト & 初音ミク"];
		const legend = parseHeader(
			"[Chorus: 初音ミク, <i>重音テト</i>, <b>重音テト & 初音ミク</b>]",
			known,
		);
		expect(legend?.valid).toBe(true);
		expect(legend?.voices.map(({ names }) => names)).toEqual([
			["初音ミク"],
			["重音テト"],
			["重音テト", "初音ミク"],
		]);
		// Names that have a comma or & of their own stay whole.
		expect(isCombo("Tyler, The Creator", ["Tyler, The Creator"])).toBe(false);
		expect(isCombo("A & B", ["A", "B", "A & B"])).toBe(true);
	});

	describe("Also (adding a second singer to the lines)", () => {
		const also = (text: string, at: string, endAt = at) => {
			// A caret in the line, or a selection from one text to the other.
			const from = text.indexOf(at) + (endAt === at ? 1 : 0);
			const to = endAt === at ? from : text.indexOf(endAt) + endAt.length;
			const result = assignSinger(text, from, to, B, {
				add: true,
				singers: SINGERS,
			});
			if (typeof result === "string") throw new Error(result);
			return result.text;
		};

		it("adds them to whoever sings the line already", () => {
			expect(also("[Verse: A, <i>B</i>]\none\n<i>two</i>", "one")).toBe(
				"[Verse: A & B, <i>B</i>]\none\n<i>two</i>",
			);
		});

		it("takes a selection of several lines", () => {
			expect(also("[Verse: A]\none\ntwo", "one", "two")).toBe(
				"[Verse: A & B]\none\ntwo",
			);
		});

		it("just gives the line to them when nobody sings it yet", () => {
			expect(also("[Verse]\none\ntwo", "one")).toBe("[Verse: B]\none\ntwo");
		});

		it("needs a section header", () => {
			expect(assignSinger("one", 0, 0, B, { add: true })).toBe("noHeader");
		});
	});
});
