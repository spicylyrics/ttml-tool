import { describe, expect, it } from "vitest";
import { monoMix } from "./mono-mix";

const source = (...channels: Float32Array[]) => ({
	numberOfChannels: channels.length,
	length: channels[0].length,
	getChannelData: (channel: number) =>
		channels[channel] as Float32Array<ArrayBuffer>,
});

describe("monoMix", () => {
	it("returns a mono source as is", () => {
		const only = Float32Array.of(0.5, -0.5);
		expect(monoMix(source(only))).toBe(only);
	});

	it("keeps audio that is only on the right", () => {
		const left = Float32Array.of(0, 0);
		const right = Float32Array.of(1, -0.5);
		expect(Array.from(monoMix(source(left, right)))).toEqual([0.5, -0.25]);
	});

	it("averages every channel without touching the source", () => {
		const a = Float32Array.of(0.75);
		const b = Float32Array.of(0.25);
		const c = Float32Array.of(0.5);
		expect(Array.from(monoMix(source(a, b, c)))).toEqual([0.5]);
		expect(a[0]).toBe(0.75);
	});
});
