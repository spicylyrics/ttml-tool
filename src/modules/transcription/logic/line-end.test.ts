import { describe, expect, it } from "vitest";
import { stripLineEnd } from "./line-end";
import { findProblems, fixProblem } from "./transcript-checks";

describe("stripLineEnd", () => {
	it("takes a comma, period or ellipsis off the end", () => {
		expect(stripLineEnd("Hold me,")).toBe("Hold me");
		expect(stripLineEnd("Hold me.")).toBe("Hold me");
		expect(stripLineEnd("Hold me...")).toBe("Hold me");
		expect(stripLineEnd("Hold me…")).toBe("Hold me");
		expect(stripLineEnd("Hold me,  ")).toBe("Hold me");
	});

	it("finds it under a closing voice tag or parenthesis", () => {
		expect(stripLineEnd("<i>Hold me,</i>")).toBe("<i>Hold me</i>");
		expect(stripLineEnd("<b>Hold me.</b>")).toBe("<b>Hold me</b>");
		expect(stripLineEnd("<b><i>Hold me.</i></b>")).toBe(
			"<b><i>Hold me</i></b>",
		);
		expect(stripLineEnd("Hold me (Yeah,)")).toBe("Hold me (Yeah)");
		expect(stripLineEnd("Hold me (Yeah),")).toBe("Hold me (Yeah)");
		expect(stripLineEnd("<i>Hold me (Yeah.)</i>.")).toBe(
			"<i>Hold me (Yeah)</i>",
		);
	});

	it("leaves a question or exclamation mark alone", () => {
		expect(stripLineEnd("Hold me?")).toBe("Hold me?");
		expect(stripLineEnd("Hold me!")).toBe("Hold me!");
		expect(stripLineEnd("Hold me!...")).toBe("Hold me!");
		expect(stripLineEnd("<i>Hold me?</i>")).toBe("<i>Hold me?</i>");
	});

	it("keeps the period of an abbreviation", () => {
		expect(stripLineEnd("Also known as a.k.a.")).toBe("Also known as a.k.a.");
		expect(stripLineEnd("It's 9 p.m.")).toBe("It's 9 p.m.");
		expect(stripLineEnd("Call Mr.")).toBe("Call Mr.");
		expect(stripLineEnd("<i>Ask the U.S.A.</i>")).toBe("<i>Ask the U.S.A.</i>");
		// A name with periods inside never ends in one.
		expect(stripLineEnd("Feat will.i.am,")).toBe("Feat will.i.am");
	});

	it("does not empty a row of dots, or touch the middle", () => {
		expect(stripLineEnd("...")).toBe("...");
		expect(stripLineEnd("…")).toBe("…");
		expect(stripLineEnd("Well, hold me")).toBe("Well, hold me");
		expect(stripLineEnd("Hold me")).toBe("Hold me");
	});
});

describe("the line-end problem", () => {
	it("is flagged on lyric rows only, in any text", () => {
		const found = findProblems("[Chorus]\nHold me,\n<i>Tight.</i>\nGo!");
		expect(found.map(({ kind, row }) => [kind, row])).toEqual([
			["lineEnd", 1],
			["lineEnd", 2],
		]);
	});

	it("has a fix that strips it and nothing else", () => {
		const text = "Hold me,\n\n(Yeah),";
		const [first] = findProblems(text);
		expect(fixProblem(text, first)).toBe("Hold me\n\n(Yeah),");
	});
});
