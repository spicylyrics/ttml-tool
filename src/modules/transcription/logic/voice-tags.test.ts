import { describe, expect, it } from "vitest";
import { BOLD, ITALIC, toggleVoice } from "./voice-tags";

/** Toggles over the part between `|` marks (one mark is a bare cursor). */
function toggle(marked: string, bit: typeof ITALIC | typeof BOLD) {
	const from = marked.indexOf("|");
	const rest = marked.slice(0, from) + marked.slice(from + 1);
	const second = rest.indexOf("|");
	const to = second < 0 ? from : second;
	const text =
		second < 0 ? rest : rest.slice(0, second) + rest.slice(second + 1);
	const edit = toggleVoice(text, from, to, bit);
	if (!edit) return null;
	const out = text.slice(0, edit.from) + edit.insert + text.slice(edit.to);
	const a = Math.min(edit.anchor, edit.head);
	const z = Math.max(edit.anchor, edit.head);
	return a === z
		? `${out.slice(0, a)}|${out.slice(a)}`
		: `${out.slice(0, a)}|${out.slice(a, z)}|${out.slice(z)}`;
}

describe("toggleVoice", () => {
	it("formats the selection and takes it off again", () => {
		expect(toggle("one |two| three", ITALIC)).toBe("one <i>|two|</i> three");
		expect(toggle("one <i>|two|</i> three", ITALIC)).toBe("one |two| three");
		expect(toggle("|one| two", BOLD)).toBe("<b>|one|</b> two");
	});

	it("formats the whole row from a bare cursor, which stays put", () => {
		expect(toggle("hel|lo there", ITALIC)).toBe("<i>hel|lo there</i>");
		expect(toggle("<i>hel|lo there</i>", ITALIC)).toBe("hel|lo there");
	});

	it("writes bold italic one way round", () => {
		expect(toggle("<b>|word|</b>", ITALIC)).toBe("<i><b>|word|</b></i>");
		expect(toggle("<i>|word|</i>", BOLD)).toBe("<i><b>|word|</b></i>");
		expect(toggle("<i>one |two|</i>", BOLD)).toBe("<i>one <b>|two|</b></i>");
	});

	it("leaves spaces at the edges outside the tags", () => {
		expect(toggle("one| two |three", ITALIC)).toBe("one <i>|two|</i> three");
	});

	it("tags each selected row and skips headers and blank ones", () => {
		expect(toggle("|[Chorus]\nfirst\n\nsecond|", ITALIC)).toBe(
			"[Chorus]\n<i>|first</i>\n\n<i>second|</i>",
		);
		expect(toggle("[Cho|rus]", ITALIC)).toBeNull();
		expect(toggle("one\n|", ITALIC)).toBeNull();
	});

	it("formats a name selected inside a header", () => {
		expect(toggle("[Verse: A & |B|]", BOLD)).toBe("[Verse: A & <b>|B|</b>]");
	});

	it("splits a tag that was open over several rows", () => {
		expect(toggle("<i>one\n|two|\nthree</i>\nfour", ITALIC)).toBe(
			"<i>one</i>\n|two|\n<i>three</i>\nfour",
		);
	});
});
