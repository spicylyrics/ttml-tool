/** Enough for the widest audio bar on a high-density screen. */
const BUCKETS = 8000;

const cache = new WeakMap<AudioBuffer, Float32Array>();

/**
 * The loudest point of the averaged channels in each slice of a track, which is
 * all a waveform draws. Kept per track, so switching tracks doesn't read the
 * whole song again.
 */
export function waveformPeaks(
	buffer: Pick<AudioBuffer, "numberOfChannels" | "length" | "getChannelData">,
): Float32Array {
	const cached = cache.get(buffer as AudioBuffer);
	if (cached) return cached;
	const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) =>
		buffer.getChannelData(index),
	);
	const count = Math.min(BUCKETS, buffer.length);
	const peaks = new Float32Array(count);
	for (let bucket = 0; bucket < count; bucket++) {
		const end = Math.floor(((bucket + 1) * buffer.length) / count);
		for (let i = Math.floor((bucket * buffer.length) / count); i < end; i++) {
			let sum = 0;
			for (const channel of channels) sum += channel[i];
			const level = Math.abs(sum / channels.length);
			if (level > peaks[bucket]) peaks[bucket] = level;
		}
	}
	cache.set(buffer as AudioBuffer, peaks);
	return peaks;
}
