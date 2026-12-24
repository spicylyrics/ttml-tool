// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act, type FC } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { audioTracksAtom } from "$/modules/audio/states";
import { useSpectrogramWorker } from "./useSpectrogramWorker";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const workers: FakeWorker[] = [];

class FakeWorker {
	terminate = vi.fn();
	postMessage = vi.fn();
	constructor() {
		workers.push(this);
	}
}

const buffer = () => {
	const data = new Float32Array(8);
	return {
		numberOfChannels: 1,
		sampleRate: 48000,
		getChannelData: () => data,
	} as unknown as AudioBuffer;
};
const palette = new Uint8Array(4);
const file = new Blob();
const terminations = () => workers.map((w) => w.terminate.mock.calls.length);

afterEach(() => {
	vi.unstubAllGlobals();
	workers.length = 0;
});

describe("useSpectrogramWorker", () => {
	it("keeps one worker per loaded track across switches", () => {
		vi.stubGlobal("Worker", FakeWorker);
		const song = buffer();
		const vocals = buffer();
		const store = createStore();
		store.set(audioTracksAtom, {
			song: { file, buffer: song },
			vocals: { file, buffer: vocals, offBy: 0 },
		});
		const Harness: FC<{ shown: AudioBuffer }> = ({ shown }) => {
			useSpectrogramWorker(shown, palette);
			return null;
		};
		const root = createRoot(document.createElement("div"));
		const show = (shown: AudioBuffer) =>
			act(() =>
				root.render(
					<Provider store={store}>
						<Harness shown={shown} />
					</Provider>,
				),
			);

		show(song);
		expect(workers).toHaveLength(2);
		show(vocals);
		show(song);
		expect(workers).toHaveLength(2);
		expect(terminations()).toEqual([0, 0]);

		// Removing the vocals ends their worker and nothing else.
		act(() => store.set(audioTracksAtom, { song: { file, buffer: song } }));
		expect(terminations()).toEqual([0, 1]);

		act(() => root.unmount());
		expect(terminations()).toEqual([1, 1]);
	});
});
