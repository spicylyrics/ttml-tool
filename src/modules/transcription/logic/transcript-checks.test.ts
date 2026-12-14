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

	it("numbers rows the way the editor does", () => {
		const [problem] = findProblems("[Intro]\nOne\n\ntwo");
		expect(problem).toMatchObject({
			kind: "lineStart",
			row: 3,
			line: 2,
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
