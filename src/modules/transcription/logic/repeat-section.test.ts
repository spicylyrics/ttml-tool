import { describe, expect, it } from "vitest";
import { repeatOffer } from "./repeat-section";

const rows = (text: string) => text.split("\n");

describe("repeatOffer", () => {
	const text =
		"[Chorus: A & <i>B</i>]\none\n<i>two</i>\n\n[Verse 2]\nx\n\n[Chorus]";

	it("offers the earlier lines, with their singers", () => {
		expect(repeatOffer(rows(text), 7)).toEqual({
			type: "Chorus",
			header: 7,
			end: 8,
			lines: ["[Chorus: A & <i>B</i>]", "one", "<i>two</i>"],
		});
	});

	it("works from an empty row under it, before the next section", () => {
		const offer = repeatOffer(rows(`${text}\n\n\n[Outro]`), 8);
		expect(offer).toMatchObject({ header: 7, end: 10 });
		expect(offer?.lines).toEqual([
			"[Chorus: A & <i>B</i>]",
			"one",
			"<i>two</i>",
			"",
		]);
	});

	it("keeps singers typed on the new header", () => {
		const own = text.replace(/\[Chorus\]$/, "[Chorus: C]");
		expect(repeatOffer(rows(own), 7)?.lines[0]).toBe("[Chorus: C]");
	});

	it("says nothing once something is written, or for a new name", () => {
		expect(repeatOffer(rows(`${text}\nthree`), 7)).toBeUndefined();
		expect(repeatOffer(rows(`${text}\nthree`), 8)).toBeUndefined();
		expect(repeatOffer(rows(`${text}\n[Bridge]`), 8)).toBeUndefined();
		expect(repeatOffer(rows("[Verse 1]\na\n[Verse 2]"), 2)).toBeUndefined();
	});
});
