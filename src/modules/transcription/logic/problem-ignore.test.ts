import { describe, expect, it } from "vitest";
import {
	ignoreProblem,
	MAX_IGNORED,
	problemKey,
	withoutIgnored,
} from "./problem-ignore";
import type { TranscriptProblem } from "./transcript-checks";

const problem = (
	kind: TranscriptProblem["kind"],
	text: string,
	row = 0,
): TranscriptProblem => ({ kind, row, text, fixed: "", spans: [] });

describe("problem ignores", () => {
	it("hides an ignored problem and counts it", () => {
		const lower = problem("lineStart", "hello");
		const comma = problem("lineEnd", "hello,");
		const ignored = ignoreProblem([], lower);
		const { shown, hidden } = withoutIgnored([lower, comma], ignored);
		expect(shown).toEqual([comma]);
		expect(hidden).toBe(1);
	});

	it("follows the line to another row", () => {
		const ignored = ignoreProblem([], problem("lineStart", "hello", 3));
		expect(
			withoutIgnored([problem("lineStart", "hello", 7)], ignored).shown,
		).toEqual([]);
	});

	it("ends when the line is edited, and only hides that kind", () => {
		const ignored = ignoreProblem([], problem("lineStart", "hello"));
		const edited = problem("lineStart", "hello there");
		expect(withoutIgnored([edited], ignored).shown).toEqual([edited]);
		const other = problem("lineEnd", "hello");
		expect(withoutIgnored([other], ignored).shown).toEqual([other]);
	});

	it("ignores a problem once", () => {
		const one = problem("lineStart", "hello");
		const ignored = ignoreProblem(ignoreProblem([], one), one);
		expect(ignored).toEqual([problemKey(one)]);
	});

	it("keeps the newest ignores", () => {
		let ignored: string[] = [];
		for (let i = 0; i < MAX_IGNORED + 5; i++)
			ignored = ignoreProblem(ignored, problem("lineStart", `line ${i}`));
		expect(ignored).toHaveLength(MAX_IGNORED);
		expect(ignored[ignored.length - 1]).toBe(
			`lineStart|line ${MAX_IGNORED + 4}`,
		);
		expect(ignored).not.toContain("lineStart|line 0");
	});
});
