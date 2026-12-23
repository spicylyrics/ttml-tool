import { describe, expect, it, vi } from "vitest";
import { waveformPeaks } from "./waveform-peaks";

const track = (...channels: number[][]) => {
	const data = channels.map((samples) => new Float32Array(samples));
	return {
		numberOfChannels: data.length,
		length: data[0].length,
		getChannelData: vi.fn((channel: number) => data[channel]),
	};
};

describe("waveformPeaks", () => {
	it("keeps the loudest point of the averaged channels, either sign", () => {
		const long = Array.from({ length: 16000 }, (_, i) =>
			i === 3 ? -0.5 : i === 2 ? 0.25 : 0,
		);
		const peaks = waveformPeaks(track(long));
		expect(peaks).toHaveLength(8000);
		expect(peaks[1]).toBe(0.5);
		expect([...waveformPeaks(track([1, 0], [0, 0.5]))]).toEqual([0.5, 0.25]);
	});

	it("reads a track once", () => {
		const buffer = track([0.5, 0.25]);
		expect(waveformPeaks(buffer)).toBe(waveformPeaks(buffer));
		expect(buffer.getChannelData).toHaveBeenCalledOnce();
	});
});
