import { isTitleHeader } from "./title-header";
import { readVoices } from "./voice-tags";

/**
 * The original as plain lyrics for the importer: the italic and bold tags are
 * gone (who sings is not carried over), and the song title header Genius adds
 * above non-English lyrics is left out. Section headers stay, so the importer's
 * own section review handles them.
 */
export function textForImport(original: string) {
	return original
		.split("\n")
		.filter((row) => !isTitleHeader(row))
		.map((row) => readVoices(row).plain.trimEnd())
		.join("\n")
		.trim();
}
