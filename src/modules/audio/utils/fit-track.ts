import { monoMix } from "./mono-mix";

type TrackShape = Pick<
	AudioBuffer,
	"numberOfChannels" | "length" | "sampleRate"
>;

/** Separated stems match to within encoder padding; more than this is audible. */
const LENGTH_TOLERANCE_SECONDS = 0.1;

/**
 * How many seconds longer (negative: shorter) than the song a track is, or 0
 * when they're close enough to line up.
 */
export function lengthDifference(
	track: Pick<AudioBuffer, "duration">,
	song: Pick<AudioBuffer, "duration">,
) {
	const difference = track.duration - song.duration;
	return Math.abs(difference) <= LENGTH_TOLERANCE_SECONDS ? 0 : difference;
}

/**
 * Gives a track the song's channels and length (padded with silence or cut at
 * the end), so switching to it never moves the playhead or the duration. Both
 * come from the same AudioContext, so their sample rates already agree.
 */
export function fitTrack(
	track: AudioBuffer,
	song: TrackShape,
	createBuffer: (
		channels: number,
		length: number,
		sampleRate: number,
	) => AudioBuffer,
): AudioBuffer {
	if (
		track.numberOfChannels === song.numberOfChannels &&
		track.length === song.length
	)
		return track;
	const fitted = createBuffer(
		song.numberOfChannels,
		song.length,
		song.sampleRate,
	);
	for (let channel = 0; channel < song.numberOfChannels; channel++) {
		let source: Float32Array | null = null;
		if (song.numberOfChannels === 1) source = monoMix(track);
		else if (track.numberOfChannels === 1) source = track.getChannelData(0);
		else if (channel < track.numberOfChannels)
			source = track.getChannelData(channel);
		if (source)
			fitted.getChannelData(channel).set(source.subarray(0, song.length));
	}
	return fitted;
}
