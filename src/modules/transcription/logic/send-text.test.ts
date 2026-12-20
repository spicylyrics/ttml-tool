import { describe, expect, it } from "vitest";
import { textForImport } from "./send-text";

describe("textForImport", () => {
	it("drops the voice tags and keeps the headers and lines", () => {
		expect(
			textForImport(
				"[Verse 1: A, <i>B</i>]\nl1\n<i>l2</i>\n\n[Chorus]\n<b>c1</b>",
			),
		).toBe("[Verse 1: A, B]\nl1\nl2\n\n[Chorus]\nc1");
	});

	it("leaves out the song title header", () => {
		expect(
			textForImport('[Letra de "Despacito" ft. Daddy Yankee]\n[Verso 1]\nhola'),
		).toBe("[Verso 1]\nhola");
	});

	it("gives nothing for an empty text", () => {
		expect(textForImport("  \n")).toBe("");
	});
});
