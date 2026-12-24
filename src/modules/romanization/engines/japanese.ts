import type { IpadicFeatures, Tokenizer } from "kuromoji";
import { kanaToRomaji as toRomaji } from "kuroshiro/lib/util";
import { buildJapaneseTokenizer } from "./japanese-dictionary";

/**
 * Japanese romanization on the device, like Spicy Lyrics Mobile: kuromoji
 * (IPADIC) reads the whole line, so kanji get their reading in context and
 * words split into syllables keep it, and kuroshiro's Hepburn writes it out.
 * The spelling follows Genius romanized pages: long vowels as written
 * ("kyou", "koohii"), particles as said ("wa", "e", "o"), and a gap between
 * words with endings kept on their word ("kimi no namae o yonde ita").
 *
 * The dictionary loads the first time it's needed.
 */

let tokenizer: Promise<Tokenizer<IpadicFeatures>> | undefined;
/** The tokenizer once loaded, for code that can't wait for it. */
let loadedTokenizer: Tokenizer<IpadicFeatures> | undefined;

export const getLoadedJapaneseTokenizer = () => loadedTokenizer;

const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u;
/** Whether a text needs the Japanese dictionary: any kana in it. */
export const needsJapaneseDictionary = (text: string) => KANA.test(text);

/**
 * Process lyrics' Japanese word finder for a text, when it has kana and the
 * dictionary is loaded; otherwise it keeps splitting by character.
 */
export const loadedJapaneseWordFinder = (text: string) => {
	const tk = loadedTokenizer;
	if (!tk || !needsJapaneseDictionary(text)) return undefined;
	return (value: string) => japaneseWordStarts(tk, value);
};

export function loadJapaneseTokenizer() {
	tokenizer ??= buildJapaneseTokenizer()
		.then((built) => {
			loadedTokenizer = built;
			return built;
		})
		.catch((error) => {
			// Let the next attempt try again, after a dropped connection say.
			tokenizer = undefined;
			throw error;
		});
	return tokenizer;
}

const MACRONS: Record<string, string> = {
	ā: "aa",
	ī: "ii",
	ū: "uu",
	ē: "ee",
	ō: "oo",
};

/**
 * Hepburn, with ー written as the vowel again (コーヒー → koohii) and っち as
 * cchi (kocchi), the way romanized lyrics write it. A Latin word in the line
 * keeps its letters (catch).
 */
const kanaToRomaji = (kana: string) => {
	const romaji = toRomaji(kana, "hepburn")
		.trim()
		.replace(/[āīūēō]/g, (char) => MACRONS[char] ?? char);
	return /[a-z]/i.test(kana) ? romaji : romaji.replace(/tch/g, "cch");
};

const isKanaChar = (char: string) => /[぀-ゟ゠-ヿ]/.test(char);
const isKanji = (char: string) => /[㐀-䶿一-鿏豈-﫿々]/.test(char);
const hasJapanese = (text: string) =>
	Array.from(text).some((char) => isKanaChar(char) || isKanji(char));
const toKatakana = (text: string) =>
	text.replace(/[ぁ-ゖ]/g, (char) =>
		String.fromCharCode(char.charCodeAt(0) + 0x60),
	);

/**
 * Half-width katakana (ｿﾝﾅ) as the dictionary knows it (ソンナ), one
 * character for one, so every syllable keeps its length.
 */
const widenKatakana = (text: string) =>
	text.replace(/[｡-ﾟ]/g, (char) => {
		const wide = char.normalize("NFKC");
		return wide.length === 1 ? wide : char;
	});

interface Token {
	surface: string;
	/** Katakana as written, with particles as said. */
	reading: string;
	pos: string;
	posDetail: string;
	/** UTF-16 offset in the line. */
	position: number;
}

const known = (value: string | undefined) =>
	value && value !== "*" ? value : undefined;

/** The particles that aren't said as written. */
const PARTICLES: Record<string, string> = { は: "ワ", へ: "エ", を: "ヲ" };

/**
 * Older and variant forms of kanji (樂, 會, 噓) the dictionary only knows in
 * their standard form. One character for one, so the line keeps its length.
 */
// biome-ignore format: a table reads better in rows
const VARIANT_KANJI: Record<string, string> = {
	樂: "楽", 會: "会", 氣: "気", 噓: "嘘", 國: "国", 學: "学", 戀: "恋", 櫻: "桜",
	來: "来", 體: "体", 聲: "声", 實: "実", 變: "変", 廣: "広", 歸: "帰", 處: "処",
	盡: "尽", 單: "単", 傳: "伝", 當: "当", 對: "対", 黑: "黒", 齒: "歯", 爲: "為",
	繪: "絵", 澤: "沢", 鐵: "鉄", 驛: "駅", 觸: "触", 點: "点", 晝: "昼", 壽: "寿",
};

/**
 * Words the dictionary doesn't have, spelled in kana so it reads them, and the
 * words around them, right: 疾うに alone reads as 疾 (unread) + うに (sea
 * urchin). Verbs are listed by their stem, so every form is covered.
 */
const RESPELLED: Record<string, string> = {
	疾う: "とう",
	揺蕩: "たゆた",
	此の: "この",
	其の: "その",
	嘘憑き: "うそつき",
	踠: "もが",
	嗤: "わら",
};
const RESPELLED_KEYS = Object.keys(RESPELLED).sort(
	(a, b) => b.length - a.length,
);

/**
 * Readings for a kanji the dictionary leaves unread on its own (鬱, 隕), used
 * only when it does: in a word it knows, a kanji keeps that word's reading.
 */
// biome-ignore format: a table reads better in rows
const LONE_KANJI: Record<string, string> = {
	鬱: "ウツ", 躁: "ソウ", 隕: "イン", 頸: "ケイ", 哀: "アイ", 儘: "ママ", 迷: "メイ",
	遊: "ユウ", 違: "チガ", 圧: "アツ", 凡: "ボン", 疾: "シツ", 搏: "ハク", 蕩: "トウ",
	剥: "ハ", 椰: "ヤ",
};

/**
 * The line as the dictionary is given it, and for each offset in it that falls
 * between two characters of the line, that offset in the line. Inside a
 * respelled word there is none.
 */
function respell(text: string) {
	let spelled = "";
	const toText = new Map<number, number>();
	let index = 0;
	while (index < text.length) {
		toText.set(spelled.length, index);
		const word = RESPELLED_KEYS.find((key) => text.startsWith(key, index));
		if (word) {
			spelled += RESPELLED[word];
			index += word.length;
		} else {
			spelled += VARIANT_KANJI[text[index]] ?? text[index];
			index++;
		}
	}
	toText.set(spelled.length, text.length);
	return { spelled, toText };
}

/** A token's reading in katakana, with particles as said. */
function readingOf(
	token: IpadicFeatures,
	previous: IpadicFeatures | undefined,
): string {
	const surface = token.surface_form;
	if (token.pos === "助詞" && PARTICLES[surface]) return PARTICLES[surface];
	if (readsSoba(token, previous)) return "ソバ";
	if (!hasJapanese(surface)) return surface;
	const reading = known(token.reading);
	if (reading) return toKatakana(reading);
	const chars = Array.from(surface);
	return chars.every((char) => isKanaChar(char) || LONE_KANJI[char])
		? chars.map((char) => LONE_KANJI[char] ?? toKatakana(char)).join("")
		: surface;
}

/**
 * 側 is gawa as the end of a phrase (右側, 向こう側) but soba when it stands on
 * its own, after の, a particle or at the start (君の側に).
 */
const readsSoba = (
	token: IpadicFeatures,
	previous: IpadicFeatures | undefined,
) =>
	token.surface_form === "側" &&
	known(token.reading) === "ガワ" &&
	(!previous || previous.pos === "助詞" || previous.pos === "連体詞");

/**
 * Words the dictionary reads wrong although it knows them: a counted phrase
 * read as its parts (二人 as ni + nin, 一歩 as ichi + ho) and 明後日 as
 * myougonichi. Matched on the tokens as the dictionary gave them, so the
 * words around keep their context, and not at the end of a number (十二人).
 */
const READINGS: Record<string, string> = {
	二人: "フタリ",
	一人: "ヒトリ",
	一歩: "イッポ",
	明後日: "アサッテ",
};
/** What a respelled counted phrase is marked as, so 先 after it starts a word (一歩 先へ), unlike 二人目. */
const COUNTED = "数詞句";
const READING_LENGTH = Math.max(
	...Object.keys(READINGS).map((word) => word.length),
);
const ENDS_IN_NUMBER = /[0-9０-９一二三四五六七八九十百千万]$/;

const applyReadings = (tokens: IpadicFeatures[]): IpadicFeatures[] => {
	const result: IpadicFeatures[] = [];
	for (let index = 0; index < tokens.length; index++) {
		let joined = "";
		let found: { word: string; count: number } | undefined;
		for (
			let end = index;
			end < tokens.length && joined.length < READING_LENGTH;
			end++
		) {
			joined += tokens[end].surface_form;
			if (READINGS[joined]) found = { word: joined, count: end - index + 1 };
		}
		const previous = result[result.length - 1]?.surface_form ?? "";
		if (found && !(found.count > 1 && ENDS_IN_NUMBER.test(previous))) {
			result.push({
				...tokens[index],
				surface_form: found.word,
				pos: "名詞",
				pos_detail_1: COUNTED,
				reading: READINGS[found.word],
			});
			index += found.count - 1;
		} else result.push(tokens[index]);
	}
	return result;
};

/**
 * The dictionary has names that end in a particle (ときを, ときの), so a
 * particle right after a word written in kana reads as part of it (tokio).
 * Such a name is read as the word and the particle.
 */
const NAME_WITH_PARTICLE = /^[ぁ-ゖー]+[をの]$/;

/** Characters outside the basic plane: most emoji, some rare kanji. */
const ASTRAL = /[\u{10000}-\u{10FFFF}]/gu;
/**
 * A private-use character. The dictionary takes it for a space, so the word
 * after an emoji reads as the start of a phrase (🎵君 → kimi, not kun).
 */
const STAND_IN = "\uE000";

/**
 * Tokenizes with a one-unit stand-in for every character outside the basic
 * plane, then puts the originals back. The tokenizer counts such a character
 * as one, but a run of them as two each, and skips as much of the text after
 * the run as it overcounted (君🎵🎵の君を loses の君).
 */
function tokenizeText(
	tk: Tokenizer<IpadicFeatures>,
	text: string,
): IpadicFeatures[] {
	const masked = text.replace(ASTRAL, STAND_IN);
	const tokens = tk.tokenize(masked);
	if (masked === text) return tokens;
	const characters = Array.from(text);
	let at = 0;
	return tokens.map((token) => {
		const start = at;
		at += token.surface_form.length;
		return { ...token, surface_form: characters.slice(start, at).join("") };
	});
}

function dictionaryTokens(
	tk: Tokenizer<IpadicFeatures>,
	text: string,
): IpadicFeatures[] {
	const split = tokenizeText(tk, text).flatMap((token): IpadicFeatures[] => {
		if (
			token.pos !== "名詞" ||
			token.pos_detail_1 !== "固有名詞" ||
			!NAME_WITH_PARTICLE.test(token.surface_form)
		)
			return [token];
		const particle = token.surface_form.slice(-1);
		const stem = tk.tokenize(token.surface_form.slice(0, -1));
		return [
			...stem.map((part) => ({
				...part,
				word_position: token.word_position + part.word_position - 1,
			})),
			{
				...token,
				surface_form: particle,
				pos: "助詞",
				pos_detail_1: particle === "の" ? "連体化" : "格助詞",
				reading: toKatakana(particle),
				word_position: token.word_position + token.surface_form.length - 1,
			},
		];
	});
	return applyReadings(split);
}

function tokenize(tk: Tokenizer<IpadicFeatures>, text: string): Token[] {
	const { spelled, toText } = respell(text);
	// Back onto the line as written. A token that ends inside a respelled word
	// takes the next one in, so every token is a piece of the line.
	const tokens: Token[] = [];
	let offset = 0;
	let position = 0;
	let pending: Omit<Token, "surface" | "position"> | undefined;
	const raw = dictionaryTokens(tk, spelled);
	for (const [index, token] of raw.entries()) {
		const previous = raw
			.slice(0, index)
			.reverse()
			.find((before) => before.pos_detail_1 !== "空白");
		pending ??= {
			reading: "",
			pos: token.pos,
			posDetail: token.pos_detail_1,
		};
		pending.reading += readingOf(token, previous);
		offset += token.surface_form.length;
		const end = toText.get(offset);
		if (end === undefined) continue;
		tokens.push({
			...pending,
			surface: text.slice(position, end),
			position,
		});
		pending = undefined;
		position = end;
	}
	// A lone っ the dictionary reads as a verb ending is slang made from the
	// word before (クラ|っ|ちゃっ|た): it joins that word, which then inflects.
	for (let index = 1; index < tokens.length; index++) {
		const token = tokens[index];
		const previous = tokens[index - 1];
		if (
			/^[っッ]$/.test(token.surface) &&
			token.pos === "動詞" &&
			hasJapanese(previous.surface)
		) {
			previous.surface += token.surface;
			previous.reading += token.reading;
			previous.pos = token.pos;
			tokens.splice(index--, 1);
		}
	}
	// A verb or adjective ending in っ takes the next token in (言っ|て → itte).
	for (let index = 0; index < tokens.length - 1; index++) {
		const token = tokens[index];
		if (
			(token.pos === "動詞" || token.pos === "形容詞") &&
			token.surface.length > 1 &&
			/[っッ]$/.test(token.surface)
		) {
			token.surface += tokens[index + 1].surface;
			token.reading += tokens[index + 1].reading;
			tokens.splice(index-- + 1, 1);
		}
	}
	return tokens;
}

const INFLECTING = new Set(["動詞", "形容詞", "助動詞"]);

/**
 * Conjunctive particles that link two clauses are words of their own (itai
 * kara, iku kedo, ame na node); the ones that make a verb form (te, de, ba,
 * nagara) stay on the verb.
 */
const LINKS_CLAUSES = new Set([
	"から",
	"けど",
	"けれど",
	"けれども",
	"が",
	"のに",
	"ので",
	"し",
	"と",
	"ものの",
]);

/** A piece of a Latin word: letters, digits or an apostrophe. */
const LATIN_WORD = /^[\p{Script=Latin}\p{N}'’]+$/u;

/**
 * Endings that stay on the word before, the way Genius writes them: verb and
 * adjective endings (yonde, ita, ikou), て/で, and suffixes (tomodachisan).
 * A copula after a noun stays its own word (suki da).
 */
const attaches = (token: Token, previous: Token | undefined) =>
	(token.pos === "助動詞" && !!previous && INFLECTING.has(previous.pos)) ||
	(token.pos === "助詞" &&
		token.posDetail === "接続助詞" &&
		!LINKS_CLAUSES.has(token.surface)) ||
	(token.posDetail === "接尾" &&
		!(previous?.posDetail === COUNTED && token.surface === "先")) ||
	// Latin letters and marks written together are one word (I'm, don't); the
	// dictionary splits them at the apostrophe.
	(!!previous &&
		LATIN_WORD.test(previous.surface) &&
		LATIN_WORD.test(token.surface)) ||
	// A one-kanji noun the dictionary split off the noun after it is part of it
	// (完|全体 → kanzentai).
	(!!previous &&
		previous.pos === "名詞" &&
		previous.posDetail === "一般" &&
		previous.surface.length === 1 &&
		isKanji(previous.surface) &&
		token.pos === "名詞" &&
		Array.from(token.surface).every(isKanji)) ||
	// Casual ん (やってんの, 抜かしてんだ) is said as part of the word before.
	(!!previous && /^[んン]$/.test(token.surface)) ||
	// A ー on its own stretches the sound before it (せー → see).
	(!!previous && /^[ーｰ〜～]+$/.test(token.surface)) ||
	// A hyphen joins the words on either side (ドキ-ドキ → doki-doki); the
	// dictionary reads it as a token of its own, so the word after it would
	// otherwise start apart.
	(!!previous && /^[-‐‑－]+$/.test(previous.surface)) ||
	stretches(token, previous);

const VOWEL_KANA: Record<string, string> = {
	ア: "a",
	イ: "i",
	ウ: "u",
	エ: "e",
	オ: "o",
};

/** A lone vowel that holds the sound before it (うるせ|え → urusee). */
const stretches = (token: Token, previous: Token | undefined) => {
	const vowel = VOWEL_KANA[toKatakana(token.surface)];
	if (!vowel || !previous || !hasJapanese(previous.surface)) return false;
	return kanaToRomaji(previous.reading).slice(-1) === vowel;
};

/**
 * A reading in sounds, the units shared out between kanji: small kana, ー,
 * ン and ッ stay with the kana before them, so a kanji never starts with
 * one (千里眼 → セン|リ|ガン, 一歩 → イッ|ポ).
 */
const morae = (reading: string) => {
	const result: string[] = [];
	for (const char of reading) {
		if (result.length === 0 || !"ャュョァィゥェォヮーンッ".includes(char))
			result.push(char);
		else result[result.length - 1] += char;
	}
	return result;
};

/** Sounds that end a kanji's Chinese reading: シン, ゴウ, ジュウ, シキ, イッ. */
const READING_TAIL = new Set(["ウ", "イ", "キ", "ク", "チ", "ツ"]);
const HAS_TAIL = /[ンッー]$/;

/**
 * How unlike one kanji's reading a piece is. A kanji's Chinese reading is a
 * sound with an optional tail (シン, ゴウ, ジュウ, シキ), which costs nothing;
 * anything else costs more the longer it runs, and more again when it ends
 * on ン or ッ, which a longer reading rarely does (アカ 1, カシン 2).
 */
const pieceCost = (piece: string[]) => {
	if (piece.length === 1) return 0;
	if (
		piece.length === 2 &&
		!HAS_TAIL.test(piece[0]) &&
		READING_TAIL.has(piece[1])
	)
		return 0;
	return (
		1 +
		Math.max(0, piece.length - 2) +
		(/[ンッ]$/.test(piece[piece.length - 1]) ? 1 : 0)
	);
};

/**
 * Every way to cut `total` sounds into `count` non-empty pieces, as lengths.
 * Capped, since a long run has too many to try.
 */
function* compositions(total: number, count: number): Generator<number[]> {
	if (count === 1) {
		yield [total];
		return;
	}
	for (let first = 1; first <= total - count + 1; first++)
		for (const rest of compositions(total - first, count - 1))
			yield [first, ...rest];
}

/**
 * Shares a reading between characters by mora. Each kanji takes a piece
 * shaped like a kanji reading where it can (赤信号 → アカ|シン|ゴウ, 従順 →
 * ジュウ|ジュン); between equally good cuts the extra mora goes to the last
 * (名前 → ナ|マエ). With fewer morae than characters, the first ones get
 * them, so nothing sung is left without a reading.
 */
const share = (reading: string, count: number) => {
	const parts = morae(reading);
	if (count > 1 && parts.length > count && parts.length <= 12) {
		let best: { cost: number; lengths: number[] } | undefined;
		for (const lengths of compositions(parts.length, count)) {
			let at = 0;
			const cost = lengths.reduce((sum, length) => {
				const piece = parts.slice(at, at + length);
				at += length;
				return sum + pieceCost(piece);
			}, 0);
			// Ties: the most even cut (足元 → アシ|モト), then the earlier pieces
			// shorter, so the extra goes last (名前 → ナ|マエ).
			const unevenness = (cut: number[]) =>
				cut.reduce(
					(sum, length) => sum + Math.abs(length - parts.length / count),
					0,
				);
			const better = () => {
				if (!best) return true;
				if (cost !== best.cost) return cost < best.cost;
				const difference = unevenness(lengths) - unevenness(best.lengths);
				if (Math.abs(difference) > 1e-9) return difference < 0;
				const known = best.lengths;
				const index = lengths.findIndex((length, i) => length !== known[i]);
				return index >= 0 && lengths[index] < known[index];
			};
			if (better()) best = { cost, lengths };
		}
		if (best) {
			let at = 0;
			return best.lengths.map((length) => {
				const piece = parts.slice(at, at + length).join("");
				at += length;
				return piece;
			});
		}
	}
	const cut = parts.length < count ? Math.round : Math.floor;
	return Array.from({ length: count }, (_, index) =>
		parts
			.slice(
				cut((index * parts.length) / count),
				cut(((index + 1) * parts.length) / count),
			)
			.join(""),
	);
};

const escapeRegExp = (text: string) =>
	text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * One kana reading per character of a word. Kana read as themselves, and
 * each run of kanji takes the reading between them (走り出す → ハシ|リ|ダ|ス);
 * a run of several kanji shares its part by mora.
 */
export function charReadings(surface: string, reading?: string): string[] {
	const chars = surface.split("");
	if (!reading) return chars;
	const runs = surface.match(/[^぀-ゟ゠-ヿ]+|[぀-ゟ゠-ヿ]+/g) ?? [];
	const pattern = new RegExp(
		`^${runs
			.map((run) =>
				isKanaChar(run[0]) ? `(${escapeRegExp(toKatakana(run))})` : "(.+?)",
			)
			.join("")}$`,
	);
	const match = reading.match(pattern);
	if (!match) {
		// No clean alignment (an unusual reading): share it over the whole word.
		return share(reading, chars.length);
	}
	return runs.flatMap((run, index) => {
		if (isKanaChar(run[0])) return toKatakana(run).split("");
		const runReading = match[index + 1];
		// 々 repeats the kanji before it, so each takes half (痛々 → イタ|イタ,
		// 人々 → ヒト|ビト).
		const parts = morae(runReading);
		if (/^.々$/.test(run) && parts.length % 2 === 0) {
			const half = parts.length / 2;
			return [parts.slice(0, half).join(""), parts.slice(half).join("")];
		}
		return share(runReading, run.length);
	});
}

/**
 * Romanizes one line's syllables with the whole line as context, one entry
 * per syllable. A syllable that ends a word gets a trailing space, the word
 * gap the rest of the app expects.
 */
export function romanizeJapaneseLine(
	tk: Tokenizer<IpadicFeatures>,
	syllables: readonly string[],
): string[] {
	const text = widenKatakana(syllables.join(""));
	const owner = syllables.flatMap((syllable, index) =>
		Array.from({ length: syllable.length }, () => index),
	);
	const startsAt: number[] = [];
	let offset = 0;
	for (const syllable of syllables) {
		startsAt.push(offset);
		offset += syllable.length;
	}
	// Each syllable's kana, piece by piece, and whether the piece starts a word.
	const kana: Array<Array<{ piece: string; newWord: boolean }>> = syllables.map(
		() => [],
	);
	const startsWord = syllables.map(() => false);
	let lastReading: string | undefined;

	const tokens = tokenize(tk, text);
	tokens.forEach((token, tokenIndex) => {
		// Punctuation never starts a word ("Oh yeah, hashiridasu"), except an
		// opening quote or bracket, which leans on the word after it
		// (不条理『しかた → Fujouri "shikata).
		const newWord =
			tokenIndex > 0 &&
			(/^[「『（(“‘〈《【]$/.test(token.surface) ||
				(/[\p{L}\p{N}]/u.test(token.surface) &&
					!attaches(token, tokens[tokenIndex - 1])));
		if (newWord) {
			const syllable = startsAt.indexOf(token.position);
			if (syllable > 0) startsWord[syllable] = true;
		}
		// 々 the dictionary didn't read repeats the kanji before it (燦々 → san san).
		const readings =
			/^々+$/.test(token.surface) &&
			!isKanaChar(token.reading[0] ?? "") &&
			lastReading
				? token.surface.split("").map(() => lastReading as string)
				: hasJapanese(token.surface)
					? charReadings(token.surface, token.reading)
					: token.surface.split("");
		const lastKana = readings.filter(Boolean).pop();
		if (lastKana) lastReading = lastKana;
		const bySyllable = new Map<number, string>();
		readings.forEach((reading, index) => {
			const syllable = owner[token.position + index];
			bySyllable.set(syllable, (bySyllable.get(syllable) ?? "") + reading);
		});
		let first = true;
		for (const [syllable, piece] of bySyllable) {
			if (piece.trim())
				kana[syllable].push({ piece, newWord: first && newWord });
			first = false;
		}
	});

	const pieces = kana.flatMap((list, syllable) =>
		list.map((entry) => ({ syllable, ...entry })),
	);
	const romaji: Array<
		Array<{ text: string; newWord: boolean; opens: boolean }>
	> = syllables.map(() => []);
	let lastVowel = "";
	pieces.forEach(({ syllable, piece, newWord }, index) => {
		let text: string;
		if (!/[っッ]$/.test(piece)) text = kanaToRomaji(piece);
		else {
			// A っ ending a syllable keeps the consonant it doubles
			// (黙っ|て → damat|te); before a vowel, a pause or the line's end it
			// is unwritten.
			const next = pieces[index + 1]
				? kanaToRomaji(pieces[index + 1].piece)
				: "";
			const doubled = next.startsWith("ch")
				? "c"
				: /^[a-z]/i.test(next) && !/^[aeioun]/i.test(next)
					? next[0]
					: "";
			text = kanaToRomaji(piece.slice(0, -1)) + doubled;
		}
		// A ー split off into its own syllable holds the vowel before it
		// (セ|ー → se|e).
		text = text
			.replace(/^ー+/, (marks) => lastVowel.repeat(marks.length))
			.replace(/[『』]/g, '"')
			.replace(/〜/g, "~");
		const vowel = text.match(/[aeiou](?=[^a-z]*$)/i)?.[0];
		if (vowel) lastVowel = vowel.toLowerCase();
		romaji[syllable].push({
			text,
			newWord,
			// Opening brackets and quotes lean on the word after them.
			opens: /^[「『（(“‘〈《【]$/.test(piece.trim()),
		});
	});

	return romaji.map((list, index) => {
		// Inside one syllable (a line that isn't split yet), words still get gaps.
		const kept = list.filter((entry) => entry.text);
		const joined = kept
			.map((entry, position) =>
				position > 0 && entry.newWord && !kept[position - 1].opens
					? ` ${entry.text}`
					: entry.text,
			)
			.join("")
			.trim();
		if (!joined) return "";
		// A gap goes after this syllable when the next one that says anything
		// starts a new word, or the lyrics have a space here.
		let next = index + 1;
		while (
			next < syllables.length &&
			!startsWord[next] &&
			romaji[next].every((entry) => !entry.text)
		)
			next++;
		const gap =
			/\s$/.test(syllables[index]) ||
			(next < syllables.length &&
				startsWord[next] &&
				!kept[kept.length - 1]?.opens);
		return gap ? `${joined} ` : joined;
	});
}

/**
 * Where each Japanese word after the first starts in a text, as UTF-16
 * offsets: the same words the romanization puts gaps between (君|の|名前|を|
 * 呼んで|いた), punctuation staying with the word before it.
 */
export function japaneseWordStarts(
	tk: Tokenizer<IpadicFeatures>,
	text: string,
): Set<number> {
	const tokens = tokenize(tk, widenKatakana(text));
	const starts = new Set<number>();
	const opens = (token: Token | undefined) =>
		!!token && /^[「『（(“‘〈《【]$/.test(token.surface);
	tokens.forEach((token, index) => {
		const previous = tokens[index - 1];
		if (!previous) return;
		// An opening quote starts the word after it.
		if (opens(token)) starts.add(token.position);
		else if (
			/[\p{L}\p{N}]/u.test(token.surface) &&
			!opens(previous) &&
			!attaches(token, previous)
		)
			starts.add(token.position);
	});
	return starts;
}
