// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { numberLines } from "./extensions";
import type { MarkupLine, MarkupLineKind } from "./markup";

const rows = (...kinds: MarkupLineKind[]): MarkupLine[] =>
	kinds.map((kind) => ({ kind, spans: [] }));

describe("numberLines", () => {
	it("gives a background line the number of the line it sits under", () => {
		expect(
			numberLines(rows("lyric", "background", "lyric", "background")),
		).toEqual([1, 1, 2, 2]);
	});

	it("skips headers, translations and blanks without breaking the count", () => {
		expect(
			numberLines(
				rows(
					"section",
					"lyric",
					"translation",
					"background",
					"blank",
					"duet",
					"romanization",
					"background",
				),
			),
		).toEqual([0, 1, 0, 1, 0, 2, 0, 2]);
	});

	it("starts at 1 when the first line is a background line", () => {
		expect(numberLines(rows("background", "background", "lyric"))).toEqual([
			1, 1, 2,
		]);
	});
});
