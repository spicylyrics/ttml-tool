// @vitest-environment jsdom
import { createStore, Provider, useAtomValue } from "jotai";
import { act } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	audioBufferAtom,
	audioPlayingAtom,
	currentTimeAtom,
} from "$/modules/audio/states";
import {
	spectrogramContainerWidthAtom,
	spectrogramScrollLeftAtom,
	spectrogramZoomAtom,
} from "$/modules/spectrogram/states";
import {
	type FollowStyle,
	spectrogramFollowOnAtom,
	spectrogramFollowStyleAtom,
} from "../states/follow-playhead";
import { useFollowPlayhead } from "./useFollowPlayhead";
import { useScrubbing } from "./useScrubbing";

vi.mock("$/modules/audio/audio-engine", () => ({
	audioEngine: { beginScrub() {}, scrubTo() {}, endScrub() {} },
}));

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

/**
 * Following scrolls the view to the playhead, and scrubbing moves the playhead
 * to the pointer when the view scrolls. Both at once chase each other, and in
 * the full app React gives up on the loop and the app crashes.
 */
describe("following while the playhead is dragged", () => {
	let root: Root;
	let store: ReturnType<typeof createStore>;
	let panel: HTMLDivElement;
	let start: ((event: React.MouseEvent) => void) | null = null;
	const seconds = () => store.get(currentTimeAtom) / 1000;
	const scrollLeft = () => store.get(spectrogramScrollLeftAtom);
	// Key presses reach React as discrete events, which it renders in sync.
	const pressPlay = () =>
		act(() => flushSync(() => store.set(audioPlayingAtom, true)));

	const mount = async (style: FollowStyle, startSeconds: number) => {
		store.set(currentTimeAtom, startSeconds * 1000);
		store.set(spectrogramScrollLeftAtom, startSeconds * 100 - 500);
		const container = document.createElement("div");
		container.getBoundingClientRect = () =>
			({ left: 0, width: 1000 }) as DOMRect;
		panel = document.createElement("div");
		panel.appendChild(container);
		const ref = { current: container };
		function Spectrogram() {
			const scroll = useAtomValue(spectrogramScrollLeftAtom);
			const zoom = useAtomValue(spectrogramZoomAtom);
			useFollowPlayhead(ref);
			start = useScrubbing(ref, scroll, zoom).handleScrubStart;
			return null;
		}
		await act(async () => {
			root.render(
				<Provider store={store}>
					<Spectrogram />
				</Provider>,
			);
		});
		act(() => {
			store.set(spectrogramFollowOnAtom, true);
			store.set(spectrogramFollowStyleAtom, style);
		});
	};
	const press = (clientX: number) =>
		act(() => {
			panel.dispatchEvent(new Event("pointerdown"));
			start?.({
				button: 0,
				preventDefault() {},
				nativeEvent: { clientX },
			} as unknown as React.MouseEvent);
		});
	const release = () =>
		act(() => {
			window.dispatchEvent(new Event("pointerup"));
			window.dispatchEvent(new MouseEvent("mouseup"));
		});

	beforeEach(() => {
		store = createStore();
		// 300 s at 100 px/s in a 1000 px view.
		store.set(audioBufferAtom, { duration: 300 } as AudioBuffer);
		store.set(spectrogramZoomAtom, 100);
		store.set(spectrogramContainerWidthAtom, 1000);
		store.set(audioPlayingAtom, false);
		root = createRoot(document.createElement("div"));
	});
	afterEach(() => {
		act(() => root.unmount());
	});

	it.each([
		["near the start, left of centre", 20, 400, 19],
		["far into the song, left of centre", 200, 400, 199],
		["far into the song, right of centre", 100, 600, 101],
	])("stays put when play is pressed %s", async (_, at, clientX, expected) => {
		await mount("continuous", at);
		press(clientX);
		pressPlay();
		expect(seconds()).toBe(expected);
	});

	it("doesn't page through the song from the right edge", async () => {
		await mount("page", 100);
		press(1000);
		pressPlay();
		expect(seconds()).toBe(105);
	});

	it("stays put when following is turned on mid-drag", async () => {
		await mount("continuous", 100);
		act(() => store.set(spectrogramFollowOnAtom, false));
		press(400);
		act(() => flushSync(() => store.set(spectrogramFollowOnAtom, true)));
		expect(seconds()).toBe(99);
	});

	it("follows again once the drag ends after play was pressed", async () => {
		await mount("continuous", 100);
		press(400);
		pressPlay();
		release();
		expect(seconds()).toBe(99);
		act(() => store.set(currentTimeAtom, 99_100));
		expect(scrollLeft()).toBe(9410);
	});
});
