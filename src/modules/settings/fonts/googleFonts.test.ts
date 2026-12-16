import { describe, expect, it } from "vitest";
import { DEFAULT_FONTS } from "./catalog";
import { fontStack } from "./fontHelpers";
import { googleFontFromStack, googleFontHref } from "./googleFonts";

describe("googleFontFromStack", () => {
	it("recognises a stack saved from the library", () => {
		expect(googleFontFromStack(fontStack("Pacifico"))).toBe("Pacifico");
		expect(googleFontFromStack(fontStack("Open Sans"))).toBe("Open Sans");
	});

	it("loads Inter when it is picked, since the app doesn't bundle it", () => {
		expect(googleFontFromStack(fontStack("Inter"))).toBe("Inter");
	});

	it("ignores every default stack, whatever font is first in it", () => {
		for (const { value } of DEFAULT_FONTS) {
			expect(googleFontFromStack(value)).toBeUndefined();
		}
	});

	it("ignores system fonts, imports and bare names", () => {
		expect(googleFontFromStack(fontStack("Segoe UI"))).toBeUndefined();
		expect(googleFontFromStack(fontStack("MyImportedFont"))).toBeUndefined();
		expect(googleFontFromStack("Pacifico")).toBeUndefined();
	});
});

describe("googleFontHref", () => {
	it("asks for regular, bold and their italics", () => {
		expect(googleFontHref("Open Sans")).toBe(
			"https://fonts.googleapis.com/css2?family=Open+Sans:ital,wght@0,400;0,700;1,400;1,700&display=swap",
		);
	});

	it("limits a preview to the letters it shows", () => {
		expect(googleFontHref("Pacifico", "Pacifico")).toContain("&text=Pacifico&");
	});
});
