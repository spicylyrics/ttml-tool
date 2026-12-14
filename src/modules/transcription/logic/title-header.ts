/*
 * The row Genius puts above lyrics that aren't in English, naming the song,
 * like `[米津玄師「Lemon」歌詞]` or `[Letra de "Despacito" ft. Daddy Yankee]`.
 */
import { isGeniusPageTitle } from "$/modules/lyric-editor/utils/section-system";
import { lineScript } from "$/modules/romanization/language";

export type TitleLanguage =
	| "ja"
	| "zh"
	| "ko"
	| "cyrillic"
	| "greek"
	| "es"
	| "pt"
	| "it"
	| "fr"
	| "de";

export const isTitleHeader = (header: string) =>
	isGeniusPageTitle(header.trim()) ||
	// `\b` wouldn't end a Cyrillic word.
	/^\[(?:letra|testo|paroles|songtext|текст)(?=[\s"«“])/iu.test(header.trim());

// Words that give a language away, mostly ones its neighbours spell otherwise.
const WORDS: [TitleLanguage, string][] = [
	[
		"es",
		"pero yo muy estoy soy eres tengo quiero contigo conmigo los las tú así qué cómo más ya y corazón",
	],
	["pt", "não você eu muito estou meu minha então também coração pra só mim"],
	["it", "che sono perché io gli della più così cuore voglio sei nel"],
	["fr", "je j'ai c'est toi moi pas avec mais dans mon cœur suis"],
	["de", "ich nicht und du mich dich ist mein auch nur ein wir"],
];
const ENGLISH = "the and you i my your it's i'm to of that love";

const list = (words: string) => new Set(words.split(" "));

/** How many different words of a list the text uses. */
const hits = (used: ReadonlySet<string>, words: string) =>
	[...list(words)].filter((word) => used.has(word)).length;

/**
 * The language of a text that isn't in English, or undefined when it is, or
 * there is too little to tell. Latin-script languages are only named on
 * several telling words, so most doubtful texts are left alone.
 */
export function titleLanguage(
	rows: readonly string[],
): TitleLanguage | undefined {
	if (rows.length < 2) return;
	const scripts = new Map<string, number>();
	for (const row of rows) {
		const script = lineScript(row);
		if (script) scripts.set(script, (scripts.get(script) ?? 0) + 1);
	}
	const share = (script: string) => (scripts.get(script) ?? 0) / rows.length;
	// Any real amount of kana means the Han-only rows are Japanese too.
	if (share("ja") >= 0.2) return "ja";
	if (share("ko") >= 0.3) return "ko";
	if (share("han") >= 0.3) return "zh";
	if (share("cyrillic") >= 0.3) return "cyrillic";
	if (share("greek") >= 0.3) return "greek";

	const used = new Set(
		rows
			.join(" ")
			.replace(/<\/?[ib]>/gi, "")
			.toLowerCase()
			.replace(/’/g, "'")
			.match(/\p{L}+(?:'\p{L}+)*/gu) ?? [],
	);
	const english = hits(used, ENGLISH);
	let best: TitleLanguage | undefined;
	let most = 2;
	for (const [language, words] of WORDS) {
		const found = hits(used, words);
		if (found > most && found >= english) {
			best = language;
			most = found;
		}
	}
	return best;
}

export interface TitleSong {
	title: string;
	artist: string;
}

const FEATURING = /\s*[([]?\s*\b(?:feat|ft)\b\.?\s+([^)\]]+)[)\]]?\s*$/i;
// A bracket inside a header would end it early.
const unbracketed = (text: string) => text.replace(/[[\]]/g, "").trim();

/**
 * The header for a song, where Genius's wording for the language is known.
 * A Vocaloid song is written the Japanese way, producer first and the voice
 * featured, which is how its tags usually have it.
 */
export function titleHeader(
	language: TitleLanguage,
	song: TitleSong,
): string | undefined {
	if (language !== "ja" && language !== "es") return;
	const featuring =
		FEATURING.exec(song.artist)?.[1] ?? FEATURING.exec(song.title)?.[1];
	const artist = unbracketed(song.artist.replace(FEATURING, ""));
	const title = unbracketed(song.title.replace(FEATURING, ""));
	if (!title || !artist) return;
	const ft = featuring ? ` ft. ${unbracketed(featuring)}` : "";
	return language === "ja"
		? `[${artist}「${title}」${ft ? `${ft} ` : ""}歌詞]`
		: `[Letra de "${title}"${ft}]`;
}
