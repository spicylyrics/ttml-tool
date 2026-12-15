import { describe, expect, it, vi } from "vitest";
import { romanizeEmptyRows, romanizeRow, songLanguage } from "./romanize";

const fake = vi.fn(async (text: string, language: string) => {
	const known: Record<string, string> = {
		君と: "kimi to",
		歌う: "utau",
		안녕: "annyeong",
	};
	return known[text] ?? `${language}:${text}`;
});

describe("romanizeRow", () => {
	it("reads each script on its own and keeps the rest", async () => {
		expect(await romanizeRow("君と love 안녕", "ja", fake)).toBe(
			"Kimi to love annyeong",
		);
	});

	it("keeps tags and parentheses around what it reads", async () => {
		expect(await romanizeRow("<i>君と</i> （歌う）", "ja", fake)).toBe(
			"<i>Kimi to</i> (utau)",
		);
	});

	it("leaves the original's closing comma or dots off", async () => {
		expect(await romanizeRow("君と、", "ja", fake)).toBe("Kimi to");
		expect(await romanizeRow("歌う...", "ja", fake)).toBe("Utau");
	});

	it("parts two scripts written together", async () => {
		expect(await romanizeRow("yeah歌う", "ja", fake)).toBe("Yeah utau");
	});

	it("has nothing to say about a Latin line", async () => {
		expect(await romanizeRow("la la la", "ja", fake)).toBe("");
	});
});

describe("romanizeEmptyRows", () => {
	it("fills only the empty rows that stand for a line", async () => {
		const filled = await romanizeEmptyRows(
			"[Verse]\nMine\n\n",
			["", "君と", "歌う", ""],
			"ja",
			fake,
		);
		expect([...filled]).toEqual([[2, "Utau"]]);
	});
});

describe("songLanguage", () => {
	it("reads Han as Japanese where there is kana", () => {
		expect(songLanguage(["今日", "きょうは"])).toBe("ja");
		expect(songLanguage(["今日", "明天"])).toBe("zh");
	});
});
