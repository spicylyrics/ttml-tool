// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
	spectrogramAppliedScrollAtom,
	spectrogramHoverPxAtom,
	spectrogramScrollLeftAtom,
} from "../states";
import { HoverCursor } from "./HoverIndicators";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("HoverCursor", () => {
	let root: Root;
	let container: HTMLDivElement;
	let store: ReturnType<typeof createStore>;
	let renders = 0;
	const line = () => container.firstElementChild as HTMLElement;

	function Counted() {
		renders++;
		return <HoverCursor isHovering isInvalidEndTime={false} />;
	}

	beforeEach(() => {
		store = createStore();
		renders = 0;
		container = document.createElement("div");
		document.body.append(container);
		root = createRoot(container);
		act(() =>
			root.render(
				<Provider store={store}>
					<Counted />
				</Provider>,
			),
		);
	});
	afterEach(() => {
		act(() => root.unmount());
		container.remove();
	});

	it("stays under the pointer as the content scrolls, without rendering", () => {
		act(() => store.set(spectrogramHoverPxAtom, 300));
		expect(line().style.left).toBe("300px");
		const before = renders;
		act(() => store.set(spectrogramAppliedScrollAtom, { zoom: 100, x: 5000 }));
		expect(line().style.left).toBe("5300px");
		act(() => store.set(spectrogramAppliedScrollAtom, { zoom: 100, x: 5090 }));
		expect(line().style.left).toBe("5390px");
		expect(renders).toBe(before);
	});

	it("uses the scroll atom until the content has been positioned", () => {
		act(() => {
			store.set(spectrogramHoverPxAtom, 40);
			store.set(spectrogramScrollLeftAtom, 700);
		});
		expect(line().style.left).toBe("740px");
	});
});
