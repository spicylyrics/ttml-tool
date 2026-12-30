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
	onmessage: ((event: { data: unknown }) => void) | null = null;
	terminate = vi.fn();
	postMessage = vi.fn();
	constructor() {
		workers.push(this);
	}
	/** Finishes the tile this worker was last asked for. */
	async finishTile(bitmap: object) {
		const { calls } = this.postMessage.mock;
		const [request] = calls[calls.length - 1];
		await act(async () =>
			this.onmessage?.({
				data: {
					type: "TILE_READY",
					reqId: request.reqId,
					imageBitmap: bitmap,
				},
			}),
		);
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

	it("draws the hidden track ahead without redrawing the screen", async () => {
		vi.stubGlobal("Worker", FakeWorker);
		const song = buffer();
		const vocals = buffer();
		const store = createStore();
		store.set(audioTracksAtom, {
			song: { file, buffer: song },
			vocals: { file, buffer: vocals, offBy: 0 },
		});
		let spectrogram!: ReturnType<typeof useSpectrogramWorker>;
		const Harness: FC<{ shown: AudioBuffer }> = ({ shown }) => {
			spectrogram = useSpectrogramWorker(shown, palette);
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
		for (const worker of workers)
			act(() => worker.onmessage?.({ data: { type: "INIT_COMPLETE" } }));

		act(() =>
			spectrogram.requestTileIfNeeded(
				{
					tileIndex: 0,
					startTime: 0,
					endTime: 5,
					gain: 1,
					height: 100,
					tileWidthPx: 128,
					paletteId: "p",
				},
				true,
			),
		);
		const drawn = spectrogram.lastTileTimestamp;
		const [songTile, vocalsTile] = [{ close() {} }, { close() {} }];
		await workers[1].finishTile(vocalsTile);
		expect(spectrogram.lastTileTimestamp).toBe(drawn);
		await workers[0].finishTile(songTile);
		expect(spectrogram.lastTileTimestamp).toBe(drawn + 1);
		expect(spectrogram.tileCache.current.get("tile-0")?.bitmap).toBe(songTile);

		show(vocals);
		expect(spectrogram.tileCache.current.get("tile-0")?.bitmap).toBe(
			vocalsTile,
		);
		act(() => root.unmount());
	});

	it("starts a failed worker again on the next switch, not before", () => {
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
		act(() =>
			workers[0].onmessage?.({
				data: { type: "FATAL_ERROR", message: "out of memory" },
			}),
		);
		show(song);
		expect(workers).toHaveLength(2);

		show(vocals);
		expect(workers).toHaveLength(3);
		show(song);
		expect(workers).toHaveLength(3);
		expect(terminations()).toEqual([1, 0, 0]);
		act(() => root.unmount());
	});
});
