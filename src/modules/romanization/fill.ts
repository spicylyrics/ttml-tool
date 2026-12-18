import type { LyricLine, LyricWord } from "$/types/ttml";
import { romanizeSyllables } from "./engines";
import { lineLanguage, type SongLanguage } from "./language";

/** What to do with words that already have romanization. */
export type ExistingMode = "fillEmpty" | "replace";

export interface LineRomanization {
	lineId: string;
	romanWords: Record<string, string>;
	romanLyric: string;
}

/**
 * The line's romanization, built from its words so the two never drift
 * apart: romanized words as written, the rest (English, punctuation) as is.
 */
export const lineRomanizationFromWords = (
	words: readonly Pick<LyricWord, "word" | "romanWord">[],
) =>
	words
		.map((word) => (word.romanWord.trim() ? word.romanWord : word.word))
		.join("")
		.replace(/\s+/g, " ")
		.trim();

/**
 * Whether a word has romanization worth keeping. Text still in kana, kanji,
 * Hangul, Cyrillic or Greek (left over from an import, say) isn't romanized.
 */
export const hasRomanization = (romanWord: string) =>
	!!romanWord.trim() &&
	!/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}]/u.test(
		romanWord,
	);

/** Letters, all of them Latin: "gimme", "God," but not "ラブ" or "Bチーム". */
export const isLatinOnly = (text: string) =>
	/\p{Script=Latin}/u.test(text) && !/(?=\p{L})\P{Script=Latin}/u.test(text);

/**
 * A letter of Latin, or of a script nothing here romanizes (Armenian, Thai):
 * a word with one stays as written when there is no reading for it.
 */
const STAYS_AS_WRITTEN =
	/(?![\p{Script=Common}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}])\p{L}/u;

/**
 * Applies new per-word romanization to a line, keeping or replacing what is
 * there, and rebuilds the line romanization. Undefined when nothing changes.
 */
export function mergeLineRomanization(
	line: LyricLine,
	romanWords: Record<string, string>,
	mode: ExistingMode,
	/**
	 * The line as a pasted page writes it, used when every word is new. Empty
	 * when the line needs none (all English).
	 */
	pageLine?: string,
): LineRomanization | undefined {
	let keptOld = false;
	const merged = line.words.map((word) => {
		const next = romanWords[word.id];
		// Replacing from a page clears romaji an English word got earlier.
		if (
			mode === "replace" &&
			next === "" &&
			word.romanWord &&
			isLatinOnly(word.word)
		)
			return { ...word, romanWord: "" };
		if (next === undefined || !next.trim()) {
			if (hasRomanization(word.romanWord)) keptOld = true;
			return word;
		}
		if (mode === "fillEmpty" && hasRomanization(word.romanWord)) {
			keptOld = true;
			return word;
		}
		// A word in a script nothing here reads comes back as written, which
		// doesn't replace a romanization someone gave it.
		if (
			next.trim() === word.word.trim() &&
			next !== word.romanWord &&
			hasRomanization(word.romanWord) &&
			!/\p{Script=Latin}/u.test(word.word) &&
			STAYS_AS_WRITTEN.test(word.word)
		) {
			keptOld = true;
			return word;
		}
		return { ...word, romanWord: next };
	});
	const romanLyric =
		pageLine !== undefined && !keptOld
			? pageLine
			: lineRomanizationFromWords(merged);
	const clearsLine =
		mode === "replace" && pageLine === "" && !keptOld && !!line.romanLyric;
	if (merged.every((word, index) => word === line.words[index]) && !clearsLine)
		return;
	return {
		lineId: line.id,
		romanWords: Object.fromEntries(
			merged.map((word) => [word.id, word.romanWord]),
		),
		romanLyric,
	};
}

/**
 * Ends a sentence: ! and ? (either width), 。, or a single full stop ("..."
 * trails off, so the next word stays lowercase).
 */
const endsSentence = (chars: readonly string[], at: number) =>
	"!?！？。".includes(chars[at]) ||
	(chars[at] === "." && chars[at - 1] !== "." && chars[at + 1] !== ".");

const LATIN_WORDS = /[\p{Script=Latin}\p{M}\p{N}'’]+/gu;
const LATIN_WORD_CHAR = /[\p{Script=Latin}\p{M}\p{N}'’]/u;

/**
 * Genius style: the first romanized word of the line and of every sentence
 * in it starts with a capital (sou kanzentai? AI? nante → Sou kanzentai? AI?
 * Nante). Words already in Latin letters stay as written ("Oh yeah ..."), and
 * so does a syllable left unchanged.
 */
export function capitalizeLine(
	romanized: readonly string[],
	syllables: readonly string[],
): string[] {
	let starts = true;
	return romanized.map((text, index) => {
		const original = syllables[index] ?? "";
		// Words that stay as written, and punctuation, are read for where
		// sentences end whether or not they were copied in.
		const read =
			text ||
			(STAYS_AS_WRITTEN.test(original) || !/\p{L}/u.test(original)
				? original
				: "");
		// Decided word by word: one syllable can hold a whole line.
		const written = new Set<string>(original.match(LATIN_WORDS));
		const changed = text !== "" && text !== original;
		const chars = Array.from(read);
		chars.forEach((char, at) => {
			if (/\p{L}/u.test(char)) {
				if (starts && changed) {
					// The whole word, so 'cause and 2am match the source.
					let from = at;
					while (from > 0 && LATIN_WORD_CHAR.test(chars[from - 1])) from--;
					let to = at;
					while (to < chars.length && LATIN_WORD_CHAR.test(chars[to])) to++;
					if (!written.has(chars.slice(from, to).join("")))
						chars[at] = char.toUpperCase();
				}
				starts = false;
			} else if (endsSentence(chars, at)) {
				starts = true;
			}
		});
		return text ? chars.join("") : "";
	});
}

/**
 * One line's romanization, one entry per syllable. Words already in Latin
 * letters ("Oh yeah"), or in a script nothing here romanizes, count as their
 * own romanization, so the romanized line reads in full in Spicy Lyrics.
 */
export async function romanizeLine(
	syllables: readonly string[],
	language: SongLanguage,
): Promise<string[]> {
	return capitalizeLine(
		(await romanizeSyllables(syllables, language)).map(
			(text, index) =>
				text ||
				(STAYS_AS_WRITTEN.test(syllables[index]) ? syllables[index] : ""),
		),
		syllables,
	);
}

/**
 * Romanizes lines on the device; lines with nothing to romanize are skipped.
 * Each line reads as a whole, so words split into syllables keep their
 * reading and the gaps between words.
 */
export async function romanizeLines(
	lines: readonly LyricLine[],
	songLanguage: SongLanguage,
	mode: ExistingMode,
): Promise<LineRomanization[]> {
	const results: LineRomanization[] = [];
	for (const line of lines) {
		const syllables = line.words.map((word) => word.word);
		const language = lineLanguage(syllables.join(""), songLanguage);
		if (!language) continue;
		const romanized = await romanizeLine(syllables, language);
		const update = mergeLineRomanization(
			line,
			Object.fromEntries(
				line.words.map((word, index) => [word.id, romanized[index] ?? ""]),
			),
			mode,
		);
		if (update) results.push(update);
	}
	return results;
}

/** Lines in the song that have something to romanize. */
export const romanizableLines = (
	lines: readonly LyricLine[],
	songLanguage: SongLanguage,
) =>
	lines.filter((line) =>
		lineLanguage(line.words.map((word) => word.word).join(""), songLanguage),
	);

/** Whether a line has any romanization yet. */
export const isLineRomanized = (line: LyricLine) =>
	line.words.some((word) => hasRomanization(word.romanWord));
