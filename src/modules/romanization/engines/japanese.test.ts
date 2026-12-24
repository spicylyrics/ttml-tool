import kuromoji, { type IpadicFeatures, type Tokenizer } from "kuromoji";
import { beforeAll, describe, expect, it } from "vitest";
import { japaneseWordStarts, romanizeJapaneseLine } from "./japanese";

let tokenizer: Tokenizer<IpadicFeatures>;

beforeAll(async () => {
	tokenizer = await new Promise((resolve, reject) =>
		kuromoji
			.builder({ dicPath: "node_modules/kuromoji/dict" })
			.build((error, built) => (error ? reject(error) : resolve(built))),
	);
}, 30_000);

const romanize = (...syllables: string[]) =>
	romanizeJapaneseLine(tokenizer, syllables);

/** The text cut where the word finder says words start. */
const words = (text: string) => {
	const starts = [...japaneseWordStarts(tokenizer, text)];
	return [0, ...starts].map((start, index) =>
		text.slice(start, starts[index] ?? text.length),
	);
};

describe("Japanese romanization", () => {
	it("reads kanji in context and gaps between words, Genius style", () => {
		expect(
			romanize("君", "の", "名", "前", "を", "呼", "ん", "で", "い", "た"),
		).toEqual([
			"kimi ",
			"no ",
			"na",
			"mae ",
			"o ",
			"yo",
			"n",
			"de ",
			"i",
			"ta",
		]);
		expect(romanize("君の名前を呼んでいた")).toEqual([
			"kimi no namae o yonde ita",
		]);
	});

	it("gives each kanji a piece shaped like a kanji reading", () => {
		expect(romanize("赤", "信", "号")).toEqual(["aka", "shin", "gou"]);
		expect(romanize("従", "順")).toEqual(["juu", "jun"]);
		expect(romanize("方", "式")).toEqual(["hou", "shiki"]);
		expect(romanize("最", "早")).toEqual(["mo", "haya"]);
		expect(romanize("痛", "々", "し", "い")).toEqual([
			"ita",
			"ita",
			"shi",
			"i",
		]);
		// Equally good cuts keep the extra sound on the last kanji.
		expect(romanize("名", "前")).toEqual(["na", "mae"]);
	});

	it("spells long vowels and particles the way Genius does", () => {
		expect(romanize("今", "日", "も")).toEqual(["kyo", "u ", "mo"]);
		expect(romanize("いっ", "しょ", "に", "コー", "ヒー", "を")).toEqual([
			"is",
			"sho ",
			"ni ",
			"koo",
			"hii ",
			"o",
		]);
		expect(romanize("東", "京", "は")).toEqual(["tou", "kyou ", "wa"]);
		expect(romanize("友", "達", "さ", "ん", "へ")).toEqual([
			"tomo",
			"dachi",
			"sa",
			"n ",
			"e",
		]);
	});

	it("keeps punctuation on the word before it", () => {
		expect(romanize("Oh yeah, 走り出す")).toEqual(["Oh yeah, hashiridasu"]);
	});

	it("gives kana inside a word their own reading", () => {
		expect(romanize("Oh ", "yeah ", "走", "り", "出", "す")).toEqual([
			"Oh ",
			"yeah ",
			"hashi",
			"ri",
			"da",
			"su",
		]);
	});

	it("keeps the doubled consonant of っ with the syllable before", () => {
		expect(romanize("黙", "っ", "て")).toEqual(["dama", "t", "te"]);
		expect(romanize("言", "っ", "て", "た")).toEqual(["i", "t", "te", "ta"]);
	});

	it("keeps a copula after a noun as its own word", () => {
		expect(romanize("好", "き", "だ", "よ")).toEqual([
			"su",
			"ki ",
			"da ",
			"yo",
		]);
	});

	it("gives a ー split into its own syllable the vowel it holds", () => {
		expect(romanize("セ", "ー", "、")).toEqual(["se", "e", ","]);
		expect(romanize("マ", "ー", "ナ")).toEqual(["ma", "a", "na"]);
	});

	it("leans an opening quote on the word after it", () => {
		expect(romanize("「", "今", "ま")).toEqual(['"', "ima ", "ma"]);
		expect(romanize("「今", "ま")).toEqual(['"ima ', "ma"]);
	});

	it("puts a gap before an opening quote inside a line", () => {
		expect(romanize("今", "『", "夢")).toEqual(["ima ", '"', "yume"]);
		expect(romanize("今『夢")).toEqual(['ima "yume']);
		expect(romanize("今", "『夢』")).toEqual(["ima ", '"yume"']);
	});

	it("reads half-width katakana", () => {
		expect(
			romanize(
				"「おい、",
				"なん",
				"で",
				"ｿﾝ",
				"ﾅ",
				"こ",
				"と",
				"や",
				"って",
				"んの？」",
			),
		).toEqual([
			'"oi, ',
			"nan",
			"de ",
			"son",
			"na ",
			"ko",
			"to ",
			"ya",
			"tte",
			'n no?"',
		]);
	});

	it("reads katakana words in any context", () => {
		expect(romanize("で", "ソンナ", "こ")).toEqual(["de ", "sonna ", "ko"]);
		expect(romanize("でソンナこと")).toEqual(["de sonna koto"]);
	});

	it("keeps word starts on the line as written around respelled words", () => {
		// 嘘憑き and 踠 are longer in kana than in the line.
		const text = "嘘憑き🎵踠いて君を";
		const starts = [...japaneseWordStarts(tokenizer, text)];
		const words = [0, ...starts].map((start, index) =>
			text.slice(start, starts[index] ?? text.length),
		);
		expect(words.join("")).toBe(text);
		expect(words.slice(-2)).toEqual(["君", "を"]);
		expect(romanize("嘘憑き", "の", "樂", "園")).toEqual([
			"usotsuki ",
			"no ",
			"raku",
			"en",
		]);
	});

	it("reads the text after emoji side by side", () => {
		// One emoji, a run, a skin tone and a flag.
		for (const emoji of ["🎵", "🎵🎵🎵", "👍🏽", "🇯🇵"])
			expect(romanize("君", emoji, "の", "君", "を")).toEqual([
				"kimi",
				`${emoji} `,
				"no ",
				"kimi ",
				"o",
			]);
		// Two runs, and one between words that are respelled for the dictionary.
		expect(romanize("君🎵🎵。君を🎵🎵")).toEqual(["kimi🎵🎵. kimi o🎵🎵"]);
		expect(romanize("嘘憑き🎵🎵踠いて君を")).toEqual([
			"usotsuki🎵🎵 mogaite kimi o",
		]);
	});

	it("finds the words after emoji side by side", () => {
		expect(words("君🎵🎵の君を")).toEqual(["君🎵🎵", "の", "君", "を"]);
		expect(words("嘘憑き🎵🎵踠いて君を")).toEqual([
			"嘘憑き🎵🎵",
			"踠いて",
			"君",
			"を",
		]);
	});

	it("finds where words start, particles apart", () => {
		expect(words("君の名前を呼んでいた")).toEqual([
			"君",
			"の",
			"名前",
			"を",
			"呼んで",
			"いた",
		]);
		// Slang the dictionary splits (クラ|っ|ちゃっ|た) stays one word.
		expect(words("報いにクラっちゃった")).toEqual([
			"報い",
			"に",
			"クラっちゃった",
		]);
		expect(romanize("クラっちゃった")).toEqual(["kuracchatta"]);
		expect(words("「おい、なんでｿﾝﾅことを")).toEqual([
			"「おい、",
			"なんで",
			"ｿﾝﾅ",
			"こと",
			"を",
		]);
	});

	it("keeps casual ん and a stretched vowel on the word before", () => {
		expect(romanize("抜かしてんだか")).toEqual(["nukashiten da ka"]);
		expect(romanize("うるせえな")).toEqual(["urusee na"]);
		expect(romanize("やってんの")).toEqual(["yatten no"]);
		// Not every vowel after a word stretches it.
		expect(romanize("呼んでいた")).toEqual(["yonde ita"]);
	});

	it("reads a word-initial っ part with the sound after it", () => {
		// Process lyrics' words 悪い|って|言わ, split by sound.
		expect(romanize("悪", "い", "って", "言", "わ")).toEqual([
			"waru",
			"i ",
			"tte ",
			"i",
			"wa",
		]);
	});

	it("keeps ん and っ with the kanji before them in a kanji run", () => {
		expect(romanize("千", "里", "眼")).toEqual(["sen", "ri", "gan"]);
		expect(romanize("発", "火")).toEqual(["hak", "ka"]);
		expect(romanize("支", "配")).toEqual(["shi", "hai"]);
	});

	it("stretches the vowel before a ー with no gap", () => {
		expect(romanize("せー、")).toEqual(["see,"]);
		expect(romanize("ｾｰ、")).toEqual(["see,"]);
		expect(romanize("せ", "ー、")).toEqual(["se", "e,"]);
	});

	it("repeats the kanji before 々", () => {
		expect(romanize("燦", "々", "と")).toEqual(["san", "san ", "to"]);
	});
});
