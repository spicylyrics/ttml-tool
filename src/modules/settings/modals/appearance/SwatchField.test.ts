import { describe, expect, it } from "vitest";
import { normalizeHex } from "./SwatchField";

describe("normalizeHex", () => {
	it("accepts six and three digits, with or without #, in any case", () => {
		expect(normalizeHex("#B19EEF")).toBe("#b19eef");
		expect(normalizeHex("b19eef")).toBe("#b19eef");
		expect(normalizeHex(" #abc ")).toBe("#aabbcc");
	});

	it("rejects anything else", () => {
		expect(normalizeHex("#abcd")).toBeUndefined();
		expect(normalizeHex("red")).toBeUndefined();
		expect(normalizeHex("")).toBeUndefined();
	});
});
