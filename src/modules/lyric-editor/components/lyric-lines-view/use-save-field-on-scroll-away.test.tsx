// @vitest-environment jsdom
import { act, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSaveFieldOnScrollAway } from "./use-save-field-on-scroll-away";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const save = vi.fn();
let root: Root;
let host: HTMLDivElement;

function List() {
	const viewElRef = useRef<HTMLDivElement>(null);
	useSaveFieldOnScrollAway(viewElRef, true);
	return (
		<div ref={viewElRef} data-view="">
			<input onBlur={save} />
		</div>
	);
}

const place = (element: Element, top: number, bottom: number) => {
	element.getBoundingClientRect = () => ({ top, bottom }) as DOMRect;
};
const view = () => host.querySelector("[data-view]") as HTMLElement;
const field = () => host.querySelector("input") as HTMLInputElement;
const scroll = () => act(() => view().dispatchEvent(new Event("scroll")));

beforeEach(() => {
	save.mockClear();
	host = document.createElement("div");
	document.body.append(host);
	root = createRoot(host);
	act(() => root.render(<List />));
	place(view(), 100, 500);
	act(() => field().focus());
});

afterEach(() => {
	act(() => root.unmount());
	host.remove();
});

it.each([
	["above", 60, 90],
	["below", 510, 540],
])("saves a field scrolled out %s the view", (_side, top, bottom) => {
	place(field(), top, bottom);
	scroll();
	expect(save).toHaveBeenCalledTimes(1);
});

it("keeps editing while any of the field shows", () => {
	place(field(), 80, 110);
	scroll();
	expect(save).not.toHaveBeenCalled();
	expect(document.activeElement).toBe(field());
});
