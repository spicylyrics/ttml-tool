import { describe, expect, it } from "vitest";
import { fitTrack, lengthDifference } from "./fit-track";

const makeBuffer = (channels: number[][], sampleRate = 10): AudioBuffer => {
	const data = channels.map((samples) => new Float32Array(samples));
	return {
		numberOfChannels: data.length,
		length: data[0].length,
		sampleRate,
		duration: data[0].length / sampleRate,
		getChannelData: (channel: number) => data[channel],
	} as unknown as AudioBuffer;
};
const createBuffer = (channels: number, length: number, sampleRate: number) =>
	makeBuffer(
		Array.from({ length: channels }, () => new Array(length).fill(0)),
		sampleRate,
	);
const channelsOf = (buffer: AudioBuffer) =>
	Array.from({ length: buffer.numberOfChannels }, (_, channel) => [
		...buffer.getChannelData(channel),
	]);

describe("fitTrack", () => {
	const stereoSong = makeBuffer([
		[0, 0, 0],
		[0, 0, 0],
	]);

	it("keeps a track that already matches without copying it", () => {
		const track = makeBuffer([
			[1, 2, 3],
			[4, 5, 6],
		]);
		expect(fitTrack(track, stereoSong, createBuffer)).toBe(track);
	});

	it("pads a short track and cuts a long one to the song's length", () => {
		const short = makeBuffer([[1], [2]]);
		expect(channelsOf(fitTrack(short, stereoSong, createBuffer))).toEqual([
			[1, 0, 0],
			[2, 0, 0],
		]);
		const long = makeBuffer([
			[1, 2, 3, 4],
			[5, 6, 7, 8],
		]);
		expect(channelsOf(fitTrack(long, stereoSong, createBuffer))).toEqual([
			[1, 2, 3],
			[5, 6, 7],
		]);
	});

	it("plays a mono track on both sides and mixes stereo down for a mono song", () => {
		expect(
			channelsOf(fitTrack(makeBuffer([[1, 2, 3]]), stereoSong, createBuffer)),
		).toEqual([
			[1, 2, 3],
			[1, 2, 3],
		]);
		const stereo = makeBuffer([
			[1, 1, 1],
			[3, 3, 3],
		]);
		expect(
			channelsOf(fitTrack(stereo, makeBuffer([[0, 0, 0]]), createBuffer)),
		).toEqual([[2, 2, 2]]);
	});
});

describe("lengthDifference", () => {
	it("ignores encoder padding and reports what's audible, signed", () => {
		expect(lengthDifference({ duration: 180.05 }, { duration: 180 })).toBe(0);
		expect(
			lengthDifference({ duration: 180.4 }, { duration: 180 }),
		).toBeCloseTo(0.4);
		expect(lengthDifference({ duration: 150 }, { duration: 180 })).toBe(-30);
	});
});
