import { parse, stringify } from "yaml";
import {
	type LyricLine,
	type LyricWord,
	newLyricLine,
	newLyricWord,
	type TTMLLyric,
	type TTMLMetadata,
} from "$/types/ttml";
import { LYRICS_TEXT_STYLES, lyricsToText } from "./lyrics-text";
import { textToLines } from "./text-to-lines";
import { shouldExportAsLineSynced } from "./ttml-writer";

/**
 * Lyricsfile, LRCLIB's YAML lyrics format.
 * @see https://github.com/tranxuanthang/lyricsfile/blob/main/SPECIFICATION.md
 */

const VERSION = "1.0";
/** How long the last line lasts when nothing in the file says, as in LRC. */
const LAST_LINE_MS = 10000;

interface TimedText {
	text: string;
	start?: number;
	end?: number;
}

export interface Lyricsfile {
	title: string;
	artist: string;
	album: string;
	durationMs?: number;
	lines: (TimedText & { words: TimedText[] })[];
	plain: string;
}

/** Whether pasted text is a Lyricsfile document rather than lyrics. */
export const looksLikeLyricsfile = (text: string) =>
	/^version:/m.test(text) && /^metadata:/m.test(text);

const isMapping = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
const asText = (value: unknown) => (typeof value === "string" ? value : "");
const asItems = (value: unknown) =>
	Array.isArray(value) ? value.filter(isMapping) : [];
const asMs = (value: unknown) => {
	const ms = asText(value).trim() ? Number(value) : Number.NaN;
	return Number.isFinite(ms) && ms >= 0 ? Math.round(ms) : undefined;
};
const asTimedText = (item: Record<string, unknown>): TimedText => ({
	text: asText(item.text).replace(/[\r\n]+/g, " "),
	start: asMs(item.start_ms),
	end: asMs(item.end_ms),
});

/**
 * Reads the document. Null when it is a version this reader doesn't know,
 * which the spec says not to read as 1.0. Throws on broken YAML.
 */
export function readLyricsfile(text: string): Lyricsfile | null {
	// Failsafe keeps every scalar as written, so an unquoted lyric such as
	// 007, 1.0 or null isn't turned into a number or nothing.
	const root: unknown = parse(text, { schema: "failsafe" });
	const file = isMapping(root) ? root : {};
	if (file.version !== undefined && file.version !== VERSION) return null;
	const metadata = isMapping(file.metadata) ? file.metadata : {};
	// `offset_ms` is ignored: the spec hasn't settled which way it applies.
	return {
		title: asText(metadata.title).trim(),
		artist: asText(metadata.artist).trim(),
		album: asText(metadata.album).trim(),
		durationMs: asMs(metadata.duration_ms),
		lines: asItems(file.lines).map((line) => ({
			...asTimedText(line),
			words: asItems(line.words).map(asTimedText),
		})),
		plain: asText(file.plain),
	};
}

/** The file's lyrics without timing: its own plain text, or its lines. */
export const lyricsfileText = (file: Lyricsfile) =>
	file.plain.trim() || file.lines.map((line) => line.text.trim()).join("\n");

const withoutSpaces = (text: string) => text.replace(/\s+/g, "");

/**
 * Word texts carry the spaces between words. When a file left them out, they
 * are taken from the line's text instead, so words don't run together.
 */
function wordTexts(line: Lyricsfile["lines"][number]): string[] {
	const texts = line.words.map((word) => word.text);
	const joined = texts.join("");
	if (/\s/.test(joined.trim()) || !/\s/.test(line.text.trim())) return texts;
	if (joined.trim() !== withoutSpaces(line.text)) return texts;
	let rest = line.text.trimStart();
	return texts.map((text) => {
		const word = text.trim();
		const spaces = rest.slice(word.length).match(/^\s*/)?.[0] ?? "";
		rest = rest.slice(word.length + spaces.length);
		return word + spaces;
	});
}

const timedWord = (word: string, startTime: number, endTime: number) => ({
	...newLyricWord(),
	word,
	startTime,
	endTime,
});

/** The editor keeps the spaces between words as untimed words of their own. */
const wordWithSpaces = (text: string, start: number, end: number) =>
	(text.match(/^\s+|\S(?:.*\S)?|\s+$/g) ?? []).map((part) =>
		part.trim() ? timedWord(part, start, end) : timedWord(part, 0, 0),
	);

const isSung = (word: LyricWord) => word.word.trim().length > 0;

function trimSpaces(words: LyricWord[]) {
	let start = 0;
	let end = words.length;
	while (start < end && !isSung(words[start])) start++;
	while (end > start && !isSung(words[end - 1])) end--;
	return words.slice(start, end);
}

const OPEN = /^[（(]/;
/** The end of a word in parentheses, and the punctuation after it. */
const CLOSE = /^([^（(）)]*)[）)]([^\s（(）)\p{L}\p{N}]*)$/u;

const lineText = (line: LyricLine) =>
	line.words.map((word) => word.word).join("");

/** One pair of parentheses around everything. */
const isParenthesized = (text: string) => /^[（(][^()（）]+[）)]$/.test(text);

/**
 * Lyricsfile has no background vocals and writes them in parentheses. Timed
 * words in parentheses, anywhere in a line, become one background line after
 * it, or the line itself when nothing else is in it. A line whose parentheses
 * don't pair up, or that are part of a word, stays as it is. Only for lines
 * timed by word: TTML has no background vocals in line-synced ones.
 */
function splitBackground(line: LyricLine): LyricLine[] {
	const main: LyricWord[] = [];
	const background: LyricWord[] = [];
	let inside = false;
	for (const [index, source] of line.words.entries()) {
		const word = { ...source };
		const previous = line.words[index - 1];
		if (!inside && OPEN.test(word.word) && (!previous || !isSung(previous))) {
			inside = true;
			word.word = word.word.replace(OPEN, "");
			if (background.length) background.push(timedWord(" ", 0, 0));
		}
		if (!inside) {
			const last = main[main.length - 1];
			// Taking words out from the middle leaves the spaces on both sides.
			if (isSung(word) || (last && isSung(last))) main.push(word);
			continue;
		}
		if (/[（(）)]/.test(word.word)) {
			const close = word.word.match(CLOSE);
			if (!close) return [line];
			inside = false;
			word.word = close[1];
			// "spot (huh), she" keeps its comma: "spot, she".
			const last = trimSpaces(main).pop();
			if (last && close[2] && !/\p{P}$/u.test(last.word)) last.word += close[2];
		}
		if (word.word) background.push(word);
	}
	const mainWords = trimSpaces(main);
	const backgroundWords = trimSpaces(background);
	if (inside || !backgroundWords.length) return [line];
	if (!mainWords.length)
		return [{ ...line, words: backgroundWords, isBG: true }];

	const starts = mainWords[0].startTime <= backgroundWords[0].startTime;
	const mainLast = mainWords[mainWords.length - 1];
	const backgroundLast = backgroundWords[backgroundWords.length - 1];
	const ends = mainLast.startTime >= backgroundLast.startTime;
	return [
		{
			...line,
			words: mainWords,
			startTime: starts ? line.startTime : mainWords[0].startTime,
			endTime: ends ? line.endTime : mainLast.endTime,
		},
		{
			...line,
			id: newLyricLine().id,
			words: backgroundWords,
			startTime: backgroundWords[0].startTime,
			endTime: backgroundLast.endTime,
			isBG: true,
		},
	];
}

function timedLines(file: Lyricsfile): LyricLine[] {
	const result: LyricLine[] = [];
	const sung = file.lines.filter((line) => line.text.trim() || line.words[0]);
	for (const [index, source] of sung.entries()) {
		const words = source.words.filter((word) => word.text.trim());
		const start = source.start ?? words[0]?.start;
		if (start === undefined) {
			result.push(...textToLines(source.text, { splitHyphens: false }));
			continue;
		}
		const nextStart = sung[index + 1]?.start;
		const afterLast =
			file.durationMs !== undefined && file.durationMs > start
				? Math.min(file.durationMs, start + LAST_LINE_MS)
				: start + LAST_LINE_MS;
		const lastStart = words[words.length - 1]?.start ?? start;
		const end = Math.max(
			lastStart,
			source.end ??
				(nextStart !== undefined && nextStart > start ? nextStart : afterLast),
		);
		const line = { ...newLyricLine(), startTime: start, endTime: end };

		const wordSynced =
			words.length > 0 && words.every((word) => word.start !== undefined);
		if (wordSynced) {
			const texts = wordTexts(source);
			line.words = trimSpaces(
				source.words.flatMap((word, i) => {
					const from = word.start ?? 0;
					const next = source.words
						.slice(i + 1)
						.find((other) => other.text.trim())?.start;
					return wordWithSpaces(
						texts[i],
						from,
						Math.max(from, word.end ?? next ?? end),
					);
				}),
			);
		} else {
			const text = source.text.trim() || words.map((w) => w.text).join("");
			line.words = [timedWord(text.trim(), start, end)];
			line.isLineSynced = true;
		}

		result.push(...(wordSynced ? splitBackground(line) : [line]));
	}
	return result;
}

export function lyricsfileToLyric(file: Lyricsfile): TTMLLyric {
	const timed = timedLines(file);
	const metadata: TTMLMetadata[] = [];
	for (const [key, value] of [
		["musicName", file.title],
		["artists", file.artist],
		["album", file.album],
	])
		if (value) metadata.push({ key, value: [value] });
	return {
		metadata,
		lyricLines: timed.length
			? timed
			: textToLines(file.plain, {
					splitHyphens: false,
					sectionHeaders: "categorize",
				}),
	};
}

interface TimedLine {
	start: number;
	end: number;
	/** Empty for a line timed as a whole. */
	words: Required<TimedText>[];
	text: string;
	isBG: boolean;
}

/** Null for a line with no timing, which Lyricsfile can only hold as plain text. */
function readTimedLine(line: LyricLine): TimedLine | null {
	const words: Required<TimedText>[] = [];
	let lead = "";
	for (const word of line.words) {
		// Spaces and words not synced yet ride on the timed word before them.
		if (isSung(word) && word.endTime > 0) {
			const start = Math.round(word.startTime);
			const end = Math.max(start, Math.round(word.endTime));
			words.push({ text: lead + word.word, start, end });
			lead = "";
		} else if (words.length) words[words.length - 1].text += word.word;
		else lead += word.word;
	}
	const text = lineText(line).trim();
	const hasLineTime = line.endTime > line.startTime;
	if (!text || (!words.length && !hasLineTime)) return null;
	const range = hasLineTime
		? { start: Math.round(line.startTime), end: Math.round(line.endTime) }
		: { start: words[0].start, end: words[words.length - 1].end };
	if (words.length) {
		words[0].text = words[0].text.trimStart();
		const last = words[words.length - 1];
		last.text = last.text.trimEnd();
	}
	return {
		...range,
		words: shouldExportAsLineSynced(line) ? [] : words,
		text,
		isBG: line.isBG,
	};
}

function inParentheses(line: TimedLine): TimedLine {
	if (isParenthesized(line.text)) return line;
	const words = line.words.map((word) => ({ ...word }));
	if (words.length) {
		words[0].text = `(${words[0].text}`;
		words[words.length - 1].text += ")";
	}
	return { ...line, words, text: `(${line.text})` };
}

/** Background vocals go in parentheses, inside their line when they start after it. */
function placeBackground(lines: TimedLine[]): TimedLine[] {
	const result: TimedLine[] = [];
	let main: TimedLine | undefined;
	for (const line of lines) {
		if (!line.isBG) {
			main = { ...line, words: line.words.map((word) => ({ ...word })) };
			result.push(main);
			continue;
		}
		const background = inParentheses(line);
		const last = main?.words[main.words.length - 1];
		if (main && last && background.words[0]?.start >= last.start) {
			last.text += " ";
			main.words.push(...background.words);
			main.text += ` ${background.text}`;
			main.end = Math.max(main.end, background.end);
			// Only one fits: a second would be read back as part of the line.
			main = undefined;
		} else result.push(background);
	}
	return result;
}

export function stringifyLyricsfile(lyric: TTMLLyric, durationMs = 0): string {
	const read = (key: string) =>
		(lyric.metadata.find((entry) => entry.key === key)?.value ?? [])
			.map((value) => value.trim())
			.filter(Boolean)
			.join(", ");
	const album = read("album");
	const lines = placeBackground(
		lyric.lyricLines.map(readTimedLine).filter((line) => line !== null),
	);
	const file = {
		version: VERSION,
		metadata: {
			title: read("musicName"),
			artist: read("artists"),
			...(album && { album }),
			...(durationMs > 0 && { duration_ms: Math.round(durationMs) }),
			instrumental: false,
		},
		...(lines.length > 0 && {
			lines: lines.map((line) => ({
				text: line.text,
				start_ms: line.start,
				end_ms: Math.max(line.start, line.end),
				...(line.words.length > 0 && {
					words: line.words.map((word, index) => {
						// Left out when it is where a reader would put it anyway.
						const implied = line.words[index + 1]?.start ?? line.end;
						return {
							text: word.text,
							start_ms: word.start,
							...(word.end !== implied && { end_ms: word.end }),
						};
					}),
				}),
			})),
		}),
		plain: lyricsToText(lyric, LYRICS_TEXT_STYLES.plain),
	};
	return stringify(file, {
		// Quotes words such as "no" and "yes", which older readers take as booleans.
		compat: "yaml-1.1",
		aliasDuplicateObjects: false,
		blockQuote: "literal",
		indentSeq: false,
		lineWidth: 0,
		singleQuote: true,
	});
}
