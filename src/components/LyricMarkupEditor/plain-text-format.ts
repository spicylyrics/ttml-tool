import type { LyricMarkupFormat } from "./markup";

/**
 * Text that never goes back into lyric lines: headers as pills, everything else
 * as plain rows. No role prefixes and no syllable splits, so a row may start
 * with `<i>`.
 */
export const PLAIN_TEXT_MARKUP: LyricMarkupFormat = {
	mode: "lyric",
	lineSeparatorMode: "interleaved-line",
	lineSeparator: "|",
	swapTransAndRoman: false,
	wordSeparator: "",
	enableSpecialPrefix: false,
	bgLyricPrefix: "",
	duetLyricPrefix: "",
	makeSections: true,
};
