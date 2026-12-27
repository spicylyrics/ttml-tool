import { describe, expect, it } from "vitest";
import { letterScaleSpline } from "./animation-curves";
import {
	heldLetterTargets,
	letterGlowAt,
	wordGradientAt,
} from "./token-animation";

describe("wordGradientAt", () => {
	it("sweeps from -20% normally and from -50% in Simple Lyrics mode", () => {
		expect(wordGradientAt("not-sung", 0, false)).toBe(-20);
		expect(wordGradientAt("active", 0.5, false)).toBeCloseTo(40);
		expect(wordGradientAt("sung", 1, false)).toBe(100);
		expect(wordGradientAt("not-sung", 0, true)).toBe(-50);
		expect(wordGradientAt("active", 0, true)).toBe(-50);
		expect(wordGradientAt("active", 0.5, true)).toBeCloseTo(10);
		expect(wordGradientAt("sung", 1, true)).toBe(100);
	});

	it("follows the progress it is given, with no head start before the word", () => {
		// The old keyframe fill began at -27.5% after a prefill; Spicy dropped it.
		expect(wordGradientAt("active", 0.01, true)).toBeCloseTo(-48.8);
		expect(wordGradientAt("active", 0.99, true)).toBeCloseTo(68.8);
	});
});

describe("held letters", () => {
	it("follow their own timing, whatever the letters around them do", () => {
		// Second of four letters in a word sung from 0 to 2000.
		const at = (time: number) => heldLetterTargets(time, 500, 1000, 2000);
		expect(at(400).scale).toBeCloseTo(letterScaleSpline.at(0));
		expect(at(400).glow).toBeCloseTo(0);
		expect(at(850).scale).toBeCloseTo(1.175);
		// Finished while the next letter is sung: back at full size, level.
		expect(at(1200).scale).toBeCloseTo(1);
		expect(at(1200).y).toBeCloseTo(0);
	});

	it("glow from their start to the end of the word, never past full", () => {
		const glow = (time: number) =>
			heldLetterTargets(time, 500, 1000, 2000).glow;
		expect(glow(1200)).toBe(1);
		expect(glow(1800)).toBeGreaterThan(0);
		expect(glow(1800)).toBeLessThan(1);
		expect(glow(2000)).toBeCloseTo(0);
	});

	it("glow softer than in Simple Lyrics mode", () => {
		expect(letterGlowAt(1, false)).toEqual({ blur: 12, alpha: 0.8 });
		expect(letterGlowAt(1, true)).toEqual({ blur: 16, alpha: 1 });
	});
});
