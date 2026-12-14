import { describe, expect, it } from "vitest";
import { originalRows, syncParallel } from "./parallel";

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
});
