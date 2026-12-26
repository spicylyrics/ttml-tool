import { describe, expect, it } from "vitest";
import { geniusLine, geniusSections } from "./genius-text";

describe("Genius lines", () => {
	it.each([
		["hey (yeah) ('cause)", "Hey (Yeah) ('Cause)"],
		["’til the “end”!!!", '\'Til the "end"!'],
		["(ooh)", "(Ooh)"],
		["iPhone in my hand", "iPhone in my hand"],
		["24 hours (eBay)", "24 hours (eBay)"],
		["米津玄師", "米津玄師"],
	])("writes %s", (input, expected) => {
		expect(geniusLine(input)).toBe(expected);
	});
});

const headers = (...sections: [string, string][]) =>
	geniusSections(
		sections.map(([header, row]) => ({ header, rows: [row] })),
	).map((section) => section.header);

describe("Genius sections", () => {
	it("numbers verses only, and only when there are several", () => {
		expect(headers(["[Verse 1]", "a"], ["[Chorus 2]", "b"])).toEqual([
			"[Verse]",
			"[Chorus]",
		]);
		expect(
			headers(["[Verse 1: A]", "a"], ["[Pre-Chorus]", "b"], ["[Verse 2]", "c"]),
		).toEqual(["[Verse 1: A]", "[Pre-Chorus]", "[Verse 2]"]);
		expect(
			headers(["[Verse 1]", "a"], ["[Bridge]", "b"], ["[Verse 1]", "a"]),
		).toEqual(["[Verse]", "[Bridge]", "[Verse]"]);
	});

	it("turns Hook into Chorus and leaves other names alone", () => {
		expect(headers(["[Hook 2: A & B]", "a"], ["[Part II]", "b"])).toEqual([
			"[Chorus: A & B]",
			"[Part II]",
		]);
	});

	it("keeps a part that repeats right away under one header", () => {
		expect(
			geniusSections([
				{ header: "[Chorus]", rows: ["a"] },
				{ header: "[Chorus 2]", rows: ["a"] },
				{ rows: ["b"] },
				{ rows: ["c"] },
			]),
		).toEqual([
			{ header: "[Chorus]", rows: ["a", "a"] },
			{ header: undefined, rows: ["b"] },
			{ header: undefined, rows: ["c"] },
		]);
	});
});
