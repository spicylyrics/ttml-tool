// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SpicyLine } from "./model";
import { rowGap, rowGapPx, useSpicyVirtualList } from "./useSpicyVirtualList";

/** Row heights by index. jsdom has no layout, so the test supplies it. */
let heights: number[] = [];

const observers = new Set<FakeResizeObserver>();

/** Like the real one: reports an element once, then only when its size changes. */
class FakeResizeObserver {
	private seen = new Map<Element, number>();
	constructor(private callback: ResizeObserverCallback) {
		observers.add(this);
	}
	observe(target: Element) {
		this.seen.set(target, -1);
	}
	unobserve(target: Element) {
		this.seen.delete(target);
	}
	disconnect() {
		this.seen.clear();
	}
	deliver() {
		const entries: ResizeObserverEntry[] = [];
		for (const [target, last] of this.seen) {
			const size = target.isConnected
				? (target as HTMLElement).offsetHeight
				: 0;
			if (size === last) continue;
			this.seen.set(target, size);
			entries.push({
				target,
				borderBoxSize: [{ blockSize: size, inlineSize: 1000 }],
			} as unknown as ResizeObserverEntry);
		}
		if (entries.length) this.callback(entries, this);
	}
}

const deliver = () =>
	act(async () => {
		for (const observer of observers) observer.deliver();
	});

const linesNamed = (prefix: string) =>
	heights.map(
		(_, index) =>
			({
				id: `${prefix}${index}`,
				isDotLine: false,
				isBackground: false,
			}) as SpicyLine,
	);

function List({ lines }: { lines: SpicyLine[] }) {
	const viewportRef = useRef<HTMLDivElement>(null);
	const { rows, measureRow } = useSpicyVirtualList(
		lines,
		viewportRef,
		() => {},
	);
	return (
		<div ref={viewportRef}>
			{rows.map(({ index, start }) => (
				<div
					key={lines[index].id}
					ref={measureRow}
					data-index={index}
					data-start={start}
				/>
			))}
		</div>
	);
}

const layout = (["clientWidth", "clientHeight", "offsetHeight"] as const).map(
	(name) =>
		[
			name,
			Object.getOwnPropertyDescriptor(HTMLElement.prototype, name),
		] as const,
);

afterEach(() => {
	for (const [name, descriptor] of layout)
		if (descriptor)
			Object.defineProperty(HTMLElement.prototype, name, descriptor);
	observers.clear();
	vi.unstubAllGlobals();
});

describe("Spicy row gaps", () => {
	const line = (over: Partial<SpicyLine> = {}) =>
		({ isDotLine: false, isBackground: false, ...over }) as SpicyLine;
	const view = { width: 1000, lineSize: 40 };

	it("space lines by the lyric size and keep a background vocal close", () => {
		const lines = [line(), line({ isBackground: true }), line(), line()];
		expect(rowGapPx(rowGap(lines, 0), view)).toBeCloseTo(2);
		expect(rowGapPx(rowGap(lines, 1), view)).toBeCloseTo(24);
		expect(rowGapPx(rowGap(lines, 2), view)).toBeCloseTo(24);
	});

	it("leave none after an interlude or the last line", () => {
		const lines = [line({ isDotLine: true }), line()];
		expect(rowGap(lines, 0).size).toBe(0);
		expect(rowGap(lines, 1).size).toBe(0);
	});
});

describe("Spicy virtual list", () => {
	it("keeps measured heights when other lines of the same count replace them", async () => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		vi.stubGlobal("ResizeObserver", FakeResizeObserver);
		Object.defineProperties(HTMLElement.prototype, {
			// The viewport the virtualizer windows into.
			clientWidth: { configurable: true, get: () => 1000 },
			clientHeight: { configurable: true, get: () => 600 },
			offsetHeight: {
				configurable: true,
				get(this: HTMLElement) {
					const { index } = this.dataset;
					return index === undefined ? 600 : heights[Number(index)];
				},
			},
		});
		heights = [150, 150, 80, 150];
		const container = document.body.appendChild(document.createElement("div"));
		const root = createRoot(container);
		const starts = () =>
			[...container.querySelectorAll<HTMLElement>("[data-start]")].map((row) =>
				Number(row.dataset.start),
			);
		try {
			await act(async () => root.render(<List lines={linesNamed("a")} />));
			await deliver();
			expect(starts()).toEqual([0, 150, 300, 380]);

			// Another file with as many lines, wrapping the same way.
			await act(async () => root.render(<List lines={linesNamed("b")} />));
			await deliver();
			// A later resize rebuilds the positions from that row on.
			heights[0] = 200;
			await deliver();

			expect(starts()).toEqual([0, 200, 350, 430]);
		} finally {
			await act(async () => root.unmount());
			container.remove();
		}
	});
});
