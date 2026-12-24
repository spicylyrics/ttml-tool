import { describe, expect, it } from "vitest";
import {
	followOriginal,
	originalRows,
	originalSelection,
	pullHeaders,
	sectionRows,
	syncParallel,
} from "./parallel";

const SINGERS = [{ name: "歌手", roman: "Kashu" }];
const ORIGINAL =
	"[A「B」歌詞]\n\n[Verse 1: 歌手]\n一\n二\n\n[Chorus]\n三\n\n[Chorus]\n四";
const EMPTY = "[Verse 1: Kashu]\n\n\n\n[Chorus]\n\n\n[Chorus]\n";

describe("syncParallel", () => {
	it("starts with the headers, romanized, and an empty row per line", () => {
		expect(syncParallel(ORIGINAL, "", "", SINGERS)).toBe(EMPTY);
	});

	const written =
		"[Verse 1: Kashu]\none\ntwo\n\n[Chorus]\nthree\n\n[Chorus]\nfour";

	it("keeps what was written", () => {
		expect(syncParallel(ORIGINAL, written, ORIGINAL, SINGERS)).toBe(written);
	});

	it("leaves room for a line added to the original", () => {
		const next = ORIGINAL.replace("一\n", "一\n新\n");
		expect(syncParallel(next, written, ORIGINAL, SINGERS)).toBe(
			written.replace("one\n", "one\n\n"),
		);
	});

	it("keeps a line with its row when the original's is edited", () => {
		const next = ORIGINAL.replace("二", "ニ!");
		expect(syncParallel(next, written, ORIGINAL, SINGERS)).toBe(written);
	});

	it("moves a line whose original is gone to the end of its section", () => {
		const next = ORIGINAL.replace("一\n", "");
		expect(syncParallel(next, written, ORIGINAL, SINGERS)).toBe(
			written.replace("one\ntwo", "two\none"),
		);
	});

	it("keeps a section the original dropped, if it has text", () => {
		const next = ORIGINAL.replace("\n\n[Chorus]\n四", "");
		expect(syncParallel(next, written, ORIGINAL, SINGERS)).toBe(written);
	});

	it("keeps a header changed by hand, and follows the original otherwise", () => {
		const own = written.replace("[Chorus]", "[Estribillo]");
		expect(syncParallel(ORIGINAL, own, ORIGINAL, SINGERS)).toBe(own);
		const renamed = ORIGINAL.replace("[Verse 1: 歌手]", "[Intro: 歌手]");
		expect(syncParallel(renamed, written, ORIGINAL, SINGERS)).toBe(
			written.replace("Verse 1", "Intro"),
		);
	});

	it("follows a line to another voice", () => {
		const next = ORIGINAL.replace("一", "<i>一</i>");
		expect(syncParallel(next, written, ORIGINAL, SINGERS)).toBe(
			written.replace("one", "<i>one</i>"),
		);
	});

	it("leaves the text alone while there is no original", () => {
		expect(syncParallel("", written, ORIGINAL, SINGERS)).toBe(written);
	});
});

describe("originalRows", () => {
	it("says which original line each row stands for", () => {
		expect(originalRows(EMPTY, ORIGINAL)).toEqual([
			"",
			"一",
			"二",
			"",
			"",
			"三",
			"",
			"",
			"四",
		]);
	});

	it("matches the blank rows of a song without section headers", () => {
		const original = "一\n二\n\n三";
		const blank = syncParallel(original, "", "");
		expect(blank.trim()).toBe("");
		expect(originalRows(blank, original)).toEqual(["一", "二", "", "三"]);
	});

	it("matches blank rows before the first section header", () => {
		const original = "一\n\n[Chorus]\n二";
		expect(originalRows(syncParallel(original, "", ""), original)).toEqual([
			"一",
			"",
			"",
			"二",
		]);
	});
});

describe("pullHeaders", () => {
	const written =
		"[Verse 1: Kashu]\none\ntwo\n\n[Chorus]\nthree\n\n[Chorus]\nfour";

	it("leaves the original alone when no header was changed", () => {
		expect(pullHeaders(ORIGINAL, written, written, SINGERS)).toBe(ORIGINAL);
	});

	it("takes a header typed in the other text, with the original's names", () => {
		const edited = written.replace("[Chorus]\nthree", "[Chorus: Kashu]\nthree");
		expect(pullHeaders(ORIGINAL, edited, written, SINGERS)).toBe(
			ORIGINAL.replace("[Chorus]\n三", "[Chorus: 歌手]\n三"),
		);
	});

	it("does not take a header that was the same when the text was opened", () => {
		// Written by an earlier version, or by an assignment the original shares.
		const other = written.replace("[Chorus]\nthree", "[Chorus: Kashu]\nthree");
		expect(pullHeaders(ORIGINAL, other, other, SINGERS)).toBe(ORIGINAL);
	});

	it("leaves a header whose names are not singers yet", () => {
		const edited = written.replace(
			"[Chorus]\nthree",
			"[Chorus: Someone]\nthree",
		);
		expect(pullHeaders(ORIGINAL, edited, written, SINGERS)).toBe(ORIGINAL);
	});

	it("leaves it when a header was added or removed", () => {
		const added = `${written}\n\n[Outro]\nfive`;
		expect(pullHeaders(ORIGINAL, added, written, SINGERS)).toBe(ORIGINAL);
	});
});

describe("followOriginal", () => {
	const current = "[Verse 1: Kashu]\none\ntwo\n\n[Chorus: Kashu]\nthree\nfour";
	const original =
		"[Verse 1: 歌手]\n一\n二\n\n[Chorus: 歌手, <i>他</i>]\n三\n<i>四</i>";

	it("writes the header and the voices of the rows as the original has them", () => {
		expect(followOriginal(current, original, SINGERS, 5, 6)).toBe(
			"[Verse 1: Kashu]\none\ntwo\n\n[Chorus: Kashu, <i>他</i>]\nthree\n<i>four</i>",
		);
	});

	it("leaves the sections and rows outside the range alone", () => {
		const other = current.replace("[Verse 1: Kashu]", "[Verse 1: Kashu, mine]");
		expect(followOriginal(other, original, SINGERS, 6, 6)).toBe(
			other
				.replace("[Chorus: Kashu]", "[Chorus: Kashu, <i>他</i>]")
				.replace("four", "<i>four</i>"),
		);
	});

	it("leaves a row the original has no line for", () => {
		const extra = `${current}\nfive`;
		expect(followOriginal(extra, original, SINGERS, 7, 7)).toBe(
			extra.replace("[Chorus: Kashu]", "[Chorus: Kashu, <i>他</i>]"),
		);
	});
});

describe("sectionRows", () => {
	it("gives the rows from a section's header to its last row", () => {
		const text = "[A]\none\ntwo\n\n[B]\nthree";
		expect(sectionRows(text, 2)).toEqual({ from: 0, to: 3 });
		expect(sectionRows(text, 5)).toEqual({ from: 4, to: 5 });
	});
});

describe("originalSelection", () => {
	const current = "[Verse 1: Kashu]\none\ntwo\n\n[Chorus]\nthree";
	const original = "[Verse 1: 歌手]\n一\n二\n\n[Chorus]\n三";

	it("finds the rows of the original that a selection stands for", () => {
		const from = current.indexOf("one");
		const to = current.indexOf("two") + 3;
		expect(originalSelection(current, original, from, to)).toEqual({
			from: original.indexOf("一"),
			to: original.indexOf("二") + 1,
		});
	});

	it("takes a cursor to the start of its row", () => {
		const at = current.indexOf("three") + 2;
		const row = original.indexOf("三");
		expect(originalSelection(current, original, at, at)).toEqual({
			from: row,
			to: row,
		});
	});

	it("has nothing for a row the original lacks", () => {
		const extra = `${current}\nextra`;
		const at = extra.indexOf("extra");
		expect(originalSelection(extra, original, at, at)).toBeNull();
	});
});
