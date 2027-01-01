import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import { backgroundVocalsDialogAtom } from "$/states/dialogs";
import { newLyricLine } from "$/types/ttml";
import {
	resolveBackgroundVocals,
	unattachedBackground,
} from "./background-vocals";

/** One line per letter: m is a main line, b a background one. */
const song = (shape: string) =>
	[...shape].map((kind) => ({ ...newLyricLine(), isBG: kind === "b" }));
const found = (shape: string) => {
	const lines = song(shape);
	const unattached = unattachedBackground(lines);
	return lines.map((line) => (unattached.has(line) ? "x" : ".")).join("");
};

describe("background vocals without a main line", () => {
	it("finds the ones that open the song or come in a row", () => {
		expect(found("mbmb")).toBe("....");
		expect(found("bm")).toBe("x.");
		expect(found("bbmbmbb")).toBe("xx...xx");
		expect(found("mbmbbbm")).toBe("...xxx.");
		expect(found("")).toBe("");
	});

	it("doesn't ask when every one has a main line", async () => {
		const store = createStore();
		const lines = song("mbm");
		expect(await resolveBackgroundVocals(store, lines)).toBe(lines);
		expect(store.get(backgroundVocalsDialogAtom).open).toBe(false);
	});

	it("cancels an open question when another one comes up", async () => {
		const store = createStore();
		const first = resolveBackgroundVocals(store, song("bm"));
		const second = resolveBackgroundVocals(store, song("bbm"));
		expect(await first).toBeNull();
		store.get(backgroundVocalsDialogAtom).onPick?.("background");
		expect(await second).toHaveLength(3);
	});

	it.each([
		["duet", ["duet", "main", "bg"]],
		["background", ["bg", "main", "bg"]],
		[null, undefined],
	] as const)("applies the answer %s", async (choice, expected) => {
		const store = createStore();
		const result = resolveBackgroundVocals(store, song("bmb"));
		const question = store.get(backgroundVocalsDialogAtom);
		expect(question.open).toBe(true);
		question.onPick?.(choice);
		expect(
			(await result)?.map((line) =>
				line.isDuet ? "duet" : line.isBG ? "bg" : "main",
			),
		).toEqual(expected);
	});
});
