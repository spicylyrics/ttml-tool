import { afterEach, describe, expect, it, vi } from "vitest";
import { createInstalledFontCheck } from "./installedFonts";

const GENERIC_WIDTHS: Record<string, number> = {
	monospace: 100,
	serif: 200,
	"sans-serif": 300,
};

/** A canvas whose text is as wide as the first font in the stack that "exists". */
function stubCanvas(installed: string[]) {
	const context = {
		font: "",
		measureText() {
			const families = this.font
				.replace(/^\d+px /, "")
				.split(",")
				.map((family) => family.trim().replace(/"/g, ""));
			const first = families.find(
				(family) => installed.includes(family) || family in GENERIC_WIDTHS,
			);
			const width =
				first && first in GENERIC_WIDTHS ? GENERIC_WIDTHS[first] : 7;
			return { width };
		},
	};
	vi.stubGlobal("document", {
		createElement: () => ({ getContext: () => context }),
	});
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("createInstalledFontCheck", () => {
	it("accepts a font that measures differently from every generic family", () => {
		stubCanvas(["Arial"]);
		expect(createInstalledFontCheck()("Arial")).toBe(true);
	});

	it("rejects a font that falls through to the generic family it was given", () => {
		stubCanvas(["Arial"]);
		expect(createInstalledFontCheck()("Impact")).toBe(false);
	});

	it("shows every font when the canvas can't measure, rather than hiding them all", () => {
		vi.stubGlobal("document", {
			createElement: () => ({ getContext: () => null }),
		});
		expect(createInstalledFontCheck()("Anything")).toBe(true);
	});
});
