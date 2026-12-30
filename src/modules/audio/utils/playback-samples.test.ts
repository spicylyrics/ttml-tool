import { afterEach, describe, expect, it, vi } from "vitest";
import { playbackSamples, prepareSamples } from "./playback-samples";

const track = () => {
	const channels = [Float32Array.of(0.5, -0.5), Float32Array.of(0.25, 1)];
	const getChannelData = vi.fn(
		(channel: number) => channels[channel] as Float32Array<ArrayBuffer>,
	);
	return { channels, numberOfChannels: 2, getChannelData };
};

afterEach(() => vi.unstubAllGlobals());

describe("playbackSamples", () => {
	it("copies a track into shared memory once", () => {
		vi.stubGlobal("crossOriginIsolated", true);
		const buffer = track();
		prepareSamples(buffer);
		const first = playbackSamples(buffer);
		expect(playbackSamples(buffer).channels).toBe(first.channels);
		expect(buffer.getChannelData).toHaveBeenCalledTimes(2);
		expect(first.shared).toBe(true);
		expect(first.channels[0].buffer).toBeInstanceOf(SharedArrayBuffer);
		expect(Array.from(first.channels[1])).toEqual([0.25, 1]);
	});

	it("makes new copies every time where memory can't be shared", () => {
		vi.stubGlobal("crossOriginIsolated", false);
		const buffer = track();
		prepareSamples(buffer);
		expect(buffer.getChannelData).not.toHaveBeenCalled();
		const first = playbackSamples(buffer);
		const second = playbackSamples(buffer);
		expect(first.shared).toBe(false);
		expect(second.channels[0]).not.toBe(first.channels[0]);
		expect(first.channels[0]).not.toBe(buffer.channels[0]);
		expect(Array.from(second.channels[0])).toEqual([0.5, -0.5]);
	});
});
