import { describe, expect, it } from "vitest";
import { assignSinger, readLegend } from "./singers";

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

	it("keeps lines nobody has named plain", () => {
		const first = give("[Verse]\none\ntwo", 2, 2, A).text;
		expect(first).toBe("[Verse: <i>A</i>]\none\n<i>two</i>");
		expect(give(first, 1, 1, B).text).toBe(
			"[Verse: B & <i>A</i>]\none\n<i>two</i>",
		);
	});

	it("writes unison for a singer added to a line", () => {
		const base = "[Chorus: A & <i>B</i>]\none\n<i>two</i>\nthree";
		expect(give(base, 3, 3, B, { add: true }).text).toBe(
			"[Chorus: A, <i>B</i> & <b>A & B</b>]\none\n<i>two</i>\n<b>three</b>",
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
