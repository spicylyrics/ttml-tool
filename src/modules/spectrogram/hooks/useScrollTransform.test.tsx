// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	spectrogramScrollLeftAtom,
	spectrogramZoomAtom,
} from "$/modules/spectrogram/states";
import { useScrollTransform } from "./useScrollTransform";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("useScrollTransform", () => {
	let root: Root;
	let container: HTMLDivElement;
	let store: ReturnType<typeof createStore>;
	let renders = 0;

	function Harness({
		zoom,
		scrollLeft,
		isZooming = false,
	}: {
		zoom: number;
		scrollLeft: number;
		isZooming?: boolean;
	}) {
		renders++;
		const ref = useRef<HTMLDivElement>(null);
		useScrollTransform(ref, zoom, scrollLeft, isZooming, true);
		return <div ref={ref} />;
	}
	const render = (props: React.ComponentProps<typeof Harness>) =>
		act(() =>
			root.render(
				<Provider store={store}>
					<Harness {...props} />
				</Provider>,
			),
		);
	const content = () => container.firstElementChild as HTMLElement;

	beforeEach(() => {
		store = createStore();
		store.set(spectrogramZoomAtom, 100);
		store.set(spectrogramScrollLeftAtom, 0);
		renders = 0;
		container = document.createElement("div");
		document.body.append(container);
		root = createRoot(container);
	});
	afterEach(() => {
		act(() => root.unmount());
		container.remove();
	});

	it("moves with the scroll atom without waiting for a render", () => {
		render({ zoom: 100, scrollLeft: 0 });
		const before = renders;
		act(() => store.set(spectrogramScrollLeftAtom, 250));
		expect(content().style.transform).toBe("translate3d(-250px, 0, 0)");
		expect(renders).toBe(before);
	});

	it("scrolls whole pixels, and fractions while a zoom is in progress", () => {
		store.set(spectrogramScrollLeftAtom, 10.6);
		render({ zoom: 100, scrollLeft: 10.6 });
		expect(content().style.transform).toBe("translate3d(-11px, 0, 0)");
		render({ zoom: 100, scrollLeft: 10.6, isZooming: true });
		expect(content().style.transform).toBe("translate3d(-10.6px, 0, 0)");
	});

	it("keeps the rendered scroll while the zoom atom is ahead of the tiles", () => {
		store.set(spectrogramScrollLeftAtom, 40);
		render({ zoom: 100, scrollLeft: 40 });
		act(() => {
			store.set(spectrogramZoomAtom, 120);
			store.set(spectrogramScrollLeftAtom, 999);
		});
		expect(content().style.transform).toBe("translate3d(-40px, 0, 0)");
		render({ zoom: 120, scrollLeft: 999 });
		expect(content().style.transform).toBe("translate3d(-999px, 0, 0)");
	});
});
