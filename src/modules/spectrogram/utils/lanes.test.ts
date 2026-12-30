import { describe, expect, it } from "vitest";
import {
	buildLaneBoundaries,
	createLaneLayout,
	isTouchingLaneEnd,
	isTouchingLaneStart,
	type LaneLine,
} from "./lanes";

const line = (
	id: string,
	startTime: number,
	endTime: number,
	extra: Partial<LaneLine> = {},
): LaneLine => ({ id, startTime, endTime, ...extra });
const bg = (id: string, startTime: number, endTime: number) =>
	line(id, startTime, endTime, { isBG: true });

/** "row/rows" per line that shares the height. */
const rowsOf = (lines: LaneLine[], layout = createLaneLayout()) =>
	Object.fromEntries(
		[...layout(lines)].map(([id, { row, rows }]) => [id, `${row}/${rows}`]),
	);

describe("createLaneLayout", () => {
	it("leaves lines that don't overlap at full height", () => {
		expect(
			rowsOf([line("a", 0, 1000), line("b", 1000, 2000), bg("c", 3000, 4000)]),
		).toEqual({});
	});

	it("splits only the lines that overlap", () => {
		expect(
			rowsOf([
				line("a", 0, 1000),
				line("b", 1000, 3000),
				line("c", 2000, 4000),
				line("d", 4000, 5000),
			]),
		).toEqual({ b: "0/2", c: "1/2" });
	});

	it("keeps a background line under its main, even when it starts first", () => {
		expect(rowsOf([bg("echo", 500, 2000), line("a", 1000, 3000)])).toEqual({
			a: "0/2",
			echo: "1/2",
		});
	});

	it("keeps a duet line under the main one, whoever starts first", () => {
		const duet = line("two", 500, 2000, { isDuet: true });
		expect(rowsOf([duet, line("one", 1000, 3000)])).toEqual({
			one: "0/2",
			two: "1/2",
		});
	});

	it("orders main, duet and background from the top", () => {
		expect(
			rowsOf([
				bg("echo", 0, 3000),
				line("two", 500, 2500, { isDuet: true }),
				line("one", 1000, 2000),
			]),
		).toEqual({ one: "0/3", two: "1/3", echo: "2/3" });
	});

	it("reuses a free row along a chain", () => {
		expect(
			rowsOf([
				line("a", 0, 2000),
				line("b", 1500, 3500),
				line("c", 3000, 5000),
			]),
		).toEqual({ a: "0/2", b: "1/2", c: "0/2" });
	});

	it("gives three lines at once a row each", () => {
		expect(
			rowsOf([line("a", 0, 3000), line("b", 500, 2500), bg("c", 1000, 2000)]),
		).toEqual({ a: "0/3", b: "1/3", c: "2/3" });
	});

	it("never puts two overlapping background lines in one row", () => {
		expect(
			rowsOf([line("a", 0, 1000), bg("x", 800, 3000), bg("y", 500, 2000)]),
		).toEqual({ a: "0/3", y: "1/3", x: "2/3" });
	});

	it("does not count overlaps too short to see", () => {
		expect(rowsOf([line("a", 0, 1050), line("b", 1000, 2000)])).toEqual({});
		expect(rowsOf([line("a", 0, 1051), line("b", 1000, 2000)])).toEqual({
			a: "0/2",
			b: "1/2",
		});
	});

	it("gives a short line a free row it only clips", () => {
		// It runs 29 ms into the main line before and 4 ms into the one after.
		expect(
			rowsOf([
				bg("long", 0, 4000),
				line("before", 600, 2661),
				bg("short", 2632, 3311),
				line("after", 3307, 4900),
			]),
		).toEqual({ before: "0/2", long: "1/2", short: "0/2", after: "0/2" });
	});

	it("ignores untimed lines", () => {
		expect(
			rowsOf([line("a", 0, 2000), line("new", 0, 0), line("half", 500, 500)]),
		).toEqual({});
	});

	it("holds the rows until the hold is released", () => {
		const layout = createLaneLayout();
		const next = line("b", 2000, 4000);
		expect(rowsOf([line("a", 0, 2000), next], layout)).toEqual({});
		// The new end of a re-synced line runs over the next line's old start.
		const resynced = [line("a", 300, 2300), next];
		expect([...layout(resynced, true)]).toEqual([]);
		expect(rowsOf(resynced, layout)).toEqual({ a: "0/2", b: "1/2" });
	});

	it("lays out on first use even while held", () => {
		const lines = [line("a", 0, 2000), bg("echo", 500, 900)];
		expect([...createLaneLayout()(lines, true).keys()]).toEqual(["a", "echo"]);
	});
});

describe("touching edges", () => {
	const lines = [
		line("a", 0, 1000),
		line("b", 1000, 3000),
		line("c", 2000, 4000),
		line("d", 4000, 5000),
	];
	const boundaries = buildLaneBoundaries(lines, createLaneLayout()(lines));

	it("counts lines that share any height", () => {
		// A full-height line meets a half-height one in either row.
		expect(isTouchingLaneEnd(boundaries, lines[0])).toBe(true);
		expect(isTouchingLaneStart(boundaries, lines[3])).toBe(true);
	});

	it("ignores lines in another row", () => {
		const stacked = [
			line("a", 0, 2000),
			line("b", 1000, 3000),
			line("c", 2000, 4000),
		];
		const rows = buildLaneBoundaries(stacked, createLaneLayout()(stacked));
		// c takes a's row again, so those two touch and b doesn't.
		expect(isTouchingLaneEnd(rows, stacked[0])).toBe(true);
		expect(isTouchingLaneStart(rows, stacked[2])).toBe(true);
		expect(isTouchingLaneEnd(rows, stacked[1])).toBe(false);
	});
});
