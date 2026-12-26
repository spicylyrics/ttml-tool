import { describe, expect, it } from "vitest";
import { isTitleHeader, titleHeader, titleLanguage } from "./title-header";
import { findProblems, fixProblem } from "./transcript-checks";

const SPANISH = "Pero yo no sé\nSoy así y ya";

describe("titleLanguage", () => {
	it("tells the language by its script", () => {
		expect(titleLanguage(["夢ならば", "どれほど"])).toBe("ja");
		expect(titleLanguage(["我爱你", "再见"])).toBe("zh");
		expect(titleLanguage(["사랑해", "안녕"])).toBe("ko");
		expect(titleLanguage(["Привет", "мир"])).toBe("cyrillic");
	});

	it("names a Latin-script language only on several telling words", () => {
		expect(titleLanguage(SPANISH.split("\n"))).toBe("es");
		expect(titleLanguage(["Não sei o que você quer", "Eu só"])).toBe("pt");
		expect(titleLanguage(["Yo, I love the way you are", "And you know"])).toBe(
			undefined,
		);
		expect(titleLanguage(["La la la", "Na na na"])).toBeUndefined();
	});
});

describe("titleHeader", () => {
	it("writes the verified wordings, featured artists after the title", () => {
		expect(titleHeader("ja", { title: "Lemon", artist: "米津玄師" })).toBe(
			"[米津玄師「Lemon」歌詞]",
		);
		expect(
			titleHeader("ja", {
				title: "メルト",
				artist: "ryo feat. 初音ミク",
			}),
		).toBe("[ryo「メルト」 ft. 初音ミク 歌詞]");
		expect(
			titleHeader("es", {
				title: "Despacito (feat. Daddy Yankee)",
				artist: "Luis Fonsi",
			}),
		).toBe('[Letra de "Despacito" ft. Daddy Yankee]');
		expect(titleHeader("it", { title: "T", artist: "A" })).toBeUndefined();
	});

	it("is recognised again, so it isn't offered twice", () => {
		expect(isTitleHeader('[Letra de "X"]')).toBe(true);
		expect(isTitleHeader("[米津玄師「Lemon」歌詞]")).toBe(true);
		expect(isTitleHeader("[Verse 1]")).toBe(false);
	});
});

describe("the missing title problem", () => {
	const song = { title: "Canción 2", artist: "Blink 182" };

	it("adds the header above the text, once", () => {
		const [problem] = findProblems(SPANISH, song);
		expect(problem.kind).toBe("noTitle");
		const fixed = fixProblem(SPANISH, problem, song);
		expect(fixed).toBe(`[Letra de "Canción 2"]\n\n${SPANISH}`);
		expect(findProblems(fixed, song)).toEqual([]);
	});

	it("only warns where the wording or the tags are unknown", () => {
		expect(findProblems(SPANISH)[0]).toMatchObject({
			kind: "noTitle",
			fixed: "",
		});
		expect(fixProblem(SPANISH, { kind: "noTitle", row: 0 })).toBe(SPANISH);
	});

	it("isn't asked of an English text", () => {
		expect(findProblems("I love you\nAnd that's it", song)).toEqual([]);
	});
});
