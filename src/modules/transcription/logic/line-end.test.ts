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

	it("takes the full stops and commas of other scripts", () => {
		for (const mark of ["。", "｡", "．", "।", "॥", "۔", "։", "።"])
			expect(stripLineEnd(`歌う${mark}`)).toBe("歌う");
		for (const mark of ["、", "､", "，", "،", "﹐"])
			expect(stripLineEnd(`歌う${mark}`)).toBe("歌う");
		expect(stripLineEnd("夜を駆ける⋯")).toBe("夜を駆ける");
		expect(stripLineEnd("夜を駆ける。。。")).toBe("夜を駆ける");
		expect(stripLineEnd("夜を駆ける……")).toBe("夜を駆ける");
		expect(stripLineEnd("夜を駆ける、 ")).toBe("夜を駆ける");
	});

	it("steps over closing brackets and quotes", () => {
		expect(stripLineEnd("「歌う。」")).toBe("「歌う」");
		expect(stripLineEnd("『歌う、』")).toBe("『歌う』");
		expect(stripLineEnd("歌う（はい。）")).toBe("歌う（はい）");
		expect(stripLineEnd("歌う【はい、】")).toBe("歌う【はい】");
		expect(stripLineEnd("「歌う」。")).toBe("「歌う」");
		expect(stripLineEnd("He said “go,”")).toBe("He said “go”");
		expect(stripLineEnd("Don’t,’")).toBe("Don’t’");
		expect(stripLineEnd('He said "go."')).toBe('He said "go"');
	});

	it("leaves a question or exclamation mark alone, in any width", () => {
		expect(stripLineEnd("歌う？")).toBe("歌う？");
		expect(stripLineEnd("歌う！")).toBe("歌う！");
		expect(stripLineEnd("歌う！。")).toBe("歌う！");
		expect(stripLineEnd("「歌う？」、")).toBe("「歌う？」");
		// Greek `;` and Arabic `؟` are question marks.
		expect(stripLineEnd("Γιατί;")).toBe("Γιατί;");
		expect(stripLineEnd("لماذا؟")).toBe("لماذا؟");
	});

	it("keeps the Latin abbreviation exception to Latin text", () => {
		expect(stripLineEnd("Also known as a.k.a.")).toBe("Also known as a.k.a.");
		expect(stripLineEnd("и т.е.")).toBe("и т.е");
		expect(stripLineEnd("歌う。")).toBe("歌う");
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
