import { describe, expect, it } from "vitest";
import { anchorOf, rowAt } from "./scroll-anchor";

const ORIGINAL = [
	"[Verse 1]", // 0
	"one", // 1
	"two", // 2
	"three", // 3
	"", // 4
	"[Chorus]", // 5
	"four", // 6
	"five", // 7
].join("\n");

// A translation with a longer first section and a title row on top.
const OTHER = [
	"[米津玄師「Lemon」歌詞]", // 0, the song's title, not a section
	"[Verse 1]", // 1
	"a", // 2
	"b", // 3
	"c", // 4
	"d", // 5
	"", // 6
	"[Chorus]", // 7
	"e", // 8
	"f", // 9
].join("\n");

describe("scroll anchor", () => {
	it("names the section and the distance into it", () => {
		expect(anchorOf(ORIGINAL, 2)).toEqual({ section: 0, offset: 2, row: 2 });
		expect(anchorOf(ORIGINAL, 6)).toEqual({ section: 1, offset: 1, row: 6 });
	});

	it("finds the same place in another text", () => {
		const anchor = anchorOf(ORIGINAL, 6);
		expect(rowAt(OTHER, anchor)).toBe(8);
		expect(rowAt(ORIGINAL, anchor)).toBe(6);
	});

	it("stays inside the section when it is shorter there", () => {
		// Row 3 of the original's first section is past the end of a shorter one.
		const short = "[Verse 1]\nx\n\n[Chorus]\ny";
		expect(rowAt(short, anchorOf(ORIGINAL, 3))).toBe(2);
	});

	it("counts rows above the first header from the top", () => {
		const text = "intro\nmore\n[Verse]\nx";
		expect(anchorOf(text, 1)).toEqual({ section: -1, offset: 1, row: 1 });
		expect(rowAt("a\nb\nc", { section: -1, offset: 1, row: 1 })).toBe(1);
	});

	it("falls back to the same row when the other text has fewer sections", () => {
		const anchor = anchorOf(ORIGINAL, 7);
		expect(rowAt("[Verse 1]\nx\ny", anchor)).toBe(2);
	});
});
