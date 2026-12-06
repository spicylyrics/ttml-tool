import { describe, expect, it } from "vitest";
import { rgbToHex } from "./effective-color";

describe("rgbToHex", () => {
	it("pads and clamps channels", () => {
		expect(rgbToHex(0, 15, 255)).toBe("#000fff");
		expect(rgbToHex(-4, 300, 127.6)).toBe("#00ff80");
	});
});
