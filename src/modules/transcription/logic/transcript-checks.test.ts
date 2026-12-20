import { describe, expect, it } from "vitest";
import { findProblems, fixProblem } from "./transcript-checks";

const kinds = (text: string) =>
	findProblems(text).map((problem) => problem.kind);

/** Applies every fix until none are left. */
const fixAll = (text: string) => {
	let result = text;
	for (let i = 0; i < 50; i++) {
		const [problem] = findProblems(result);
		if (!problem) return result;
		result = fixProblem(result, problem);
	}
	throw new Error("The fixes don't settle");
};

describe("findProblems", () => {
	it("flags a tab left inside a line and turns it into one space", () => {
		expect(kinds("One \t two")).toEqual(["tab"]);
		expect(fixAll("\tOne\t\ttwo\t")).toBe("One two");
	});

	it("finds nothing in clean text", () => {
		expect(
			findProblems(
				"[Verse 1]\nIt's fine (Yeah)\n<i>And this</i>\n\n[Chorus]\n24 hours!\niPhone\n\n[Verse 2]\n[?]",
			),
		).toEqual([]);
	});

	it("reports the row, which the editor numbers from 1 with headers and blanks counted", () => {
		const [problem] = findProblems("[Intro]\nOne\n\ntwo");
		expect(problem).toMatchObject({
			kind: "lineStart",
			row: 3, // line 4 in the editor
			fixed: "Two",
		});
	});

	it("steps over voice tags", () => {
		expect(fixAll("<i>and</i>")).toBe("<i>And</i>");
		expect(fixAll("<i><b>and")).toBe("<i><b>And");
		expect(fixAll("</i>and")).toBe("</i>And");
		expect(fixAll("Go (<i>yeah</i>)")).toBe("Go (<i>Yeah</i>)");
		expect(findProblems("<i>24 hours</i>")).toEqual([]);
	});

	it("reports an ad-lib that opens a row once", () => {
		expect(kinds("(yeah) Go")).toEqual(["adLib"]);
		expect(kinds("go (yeah)")).toEqual(["lineStart", "adLib"]);
	});

	it("fixes quotes and exclamation marks without touching the rest", () => {
		expect(fixAll("Don’t “stop”!!!")).toBe('Don\'t "stop"!');
	});

	it("rewrites [Hook] and keeps the singer", () => {
		expect(fixAll("[Hook 2: Someone]\nLa")).toBe("[Chorus: Someone]\nLa");
	});

	it("numbers verses only", () => {
		expect(kinds("[Chorus 1]\nLa")).toEqual(["headerNumber"]);
		expect(fixAll("[Chorus 1]\nLa")).toBe("[Chorus]\nLa");
	});

	it("drops the number of an only verse, even when it repeats", () => {
		expect(kinds("[Verse 1]\nLa")).toEqual(["onlyVerseNumber"]);
		expect(fixAll("[Verse 1]\nLa\n\n[Verse 2]\nLa")).toBe(
			"[Verse]\nLa\n\n[Verse]\nLa",
		);
		expect(findProblems("[Verse 1]\nLa\n\n[Verse 2]\nDa")).toEqual([]);
		// Headers typed ahead of their words are still separate verses.
		expect(findProblems("[Verse 1]\n\n[Verse 2]")).toEqual([]);
	});

	it("never merges or reorders rows", () => {
		const text = "[Hook]\nla\n\n[Hook]\nla";
		expect(fixAll(text)).toBe("[Chorus]\nLa\n\n[Chorus]\nLa");
	});
});

describe("fixProblem", () => {
	it("leaves the text alone when the problem is already gone", () => {
		expect(fixProblem("Fine", { kind: "lineStart", row: 0 })).toBe("Fine");
		expect(fixProblem("Fine", { kind: "lineStart", row: 9 })).toBe("Fine");
	});
});

describe("where a problem is underlined", () => {
	const spans = (text: string, kind: string) =>
		findProblems(text).find((problem) => problem.kind === kind)?.spans;

	it("marks the whole row for a stray character or two", () => {
		// The comma alone would be a dot under a letter.
		expect(spans("[Intro]\n  Hello there,", "lineEnd")).toEqual([[2, 14]]);
		expect(spans("[Intro]\nHello\tthere", "tab")).toEqual([[0, 11]]);
	});

	it("marks only the text that changes when it is more than that", () => {
		expect(spans("[Hook]\nHello", "hook")).toEqual([[1, 5]]);
	});
});
