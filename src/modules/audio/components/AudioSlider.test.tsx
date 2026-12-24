// @vitest-environment jsdom
import { Theme } from "@radix-ui/themes";
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { engine, waveforms } = vi.hoisted(() => ({
	engine: {
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		seekMusic: vi.fn(),
		beginScrub: vi.fn(),
		scrubTo: vi.fn(),
		endScrub: vi.fn(),
	},
	waveforms: [] as { emit(event: string, value: number): void }[],
}));
vi.mock("$/modules/audio/audio-engine", () => ({ audioEngine: engine }));
vi.mock("$/modules/audio/utils/waveform-peaks", () => ({
	waveformPeaks: () => new Float32Array(1),
}));
vi.mock("wavesurfer.js", () => ({
	default: {
		create: () => {
			const handlers = new Map<string, (value: number) => void>();
			waveforms.push({
				emit: (event, value) => handlers.get(event)?.(value),
			});
			return {
				on: (event: string, handler: (value: number) => void) =>
					handlers.set(event, handler),
				setTime: vi.fn(),
				// Like the real one, it says nothing about a drag it cuts short.
				destroy: () => handlers.clear(),
			};
		},
	},
}));
vi.mock("./AudioRegion", () => ({ AudioRegion: () => null }));
vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

import { audioBufferAtom } from "$/modules/audio/states";
import { AudioSlider } from "./AudioSlider";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root;
let store: ReturnType<typeof createStore>;
const loadTrack = () =>
	act(() => store.set(audioBufferAtom, { duration: 100 } as AudioBuffer));

beforeEach(async () => {
	vi.clearAllMocks();
	waveforms.length = 0;
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	store = createStore();
	root = createRoot(document.createElement("div"));
	await act(async () =>
		root.render(
			<Provider store={store}>
				<Theme>
					<AudioSlider />
				</Theme>
			</Provider>,
		),
	);
	loadTrack();
});

afterEach(() => {
	act(() => root.unmount());
	vi.unstubAllGlobals();
});

it("ends the drag when switching tracks replaces the waveform", () => {
	waveforms[0].emit("dragstart", 0.2);
	waveforms[0].emit("drag", 0.4);
	loadTrack();
	expect(waveforms).toHaveLength(2);
	expect(engine.endScrub).toHaveBeenCalledTimes(1);
});

it("leaves a drag on the spectrogram alone when switching tracks", () => {
	loadTrack();
	expect(engine.endScrub).not.toHaveBeenCalled();
});

it("ends a finished drag only once", () => {
	waveforms[0].emit("dragstart", 0.2);
	waveforms[0].emit("dragend", 0.4);
	loadTrack();
	expect(engine.endScrub).toHaveBeenCalledTimes(1);
});
