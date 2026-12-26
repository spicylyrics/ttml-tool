import { describe, expect, it } from "vitest";
import { changedRanges } from "./diff-span";

describe("changedRanges", () => {
	it("marks what a fix takes away", () => {
		expect(changedRanges("Hello,", "Hello")).toEqual([[5, 6]]);
		expect(changedRanges("[Hook]", "[Chorus]")).toEqual([[1, 5]]);
		expect(changedRanges("hello", "Hello")).toEqual([[0, 1]]);
		expect(changedRanges("a\tb", "a b")).toEqual([[1, 2]]);
	});

	it("marks each place on its own", () => {
		// A quote, one letter and its closing quote are one place.
		expect(changedRanges("“a” and “b”", '"a" and "b"')).toEqual([
			[0, 3],
			[8, 11],
		]);
		expect(changedRanges("“one” and “two”", '"one" and "two"')).toEqual([
			[0, 1],
			[4, 5],
			[10, 11],
			[14, 15],
		]);
		expect(changedRanges("no!! yes!!", "no! yes!")).toHaveLength(2);
	});

	it("counts offsets like the editor, in UTF-16 units", () => {
		expect(changedRanges("𝄞 hi,", "𝄞 hi")).toEqual([[5, 6]]);
	});

	it("says nothing when nothing changed, and one stretch for a long row", () => {
		expect(changedRanges("same", "same")).toEqual([]);
		const long = "a".repeat(600);
		expect(changedRanges(`${long}x${long}`, `${long}${long}`)).toEqual([
			[600, 601],
		]);
	});
});
