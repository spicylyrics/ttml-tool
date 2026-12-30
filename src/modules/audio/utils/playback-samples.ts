type SampleSource = Pick<AudioBuffer, "numberOfChannels" | "getChannelData">;

const cache = new WeakMap<SampleSource, Float32Array<SharedArrayBuffer>[]>();

/**
 * With cross-origin isolation memory can be shared between threads. WebKit
 * (Linux and macOS desktop) reports isolation but has no SharedArrayBuffer.
 */
function canShare() {
	return (
		globalThis.crossOriginIsolated === true &&
		typeof SharedArrayBuffer === "function"
	);
}

/**
 * A track's channels for the threads that play and draw it, which only read
 * them. In shared memory they're copied once per track, so switching back to a
 * track copies nothing. Elsewhere every call makes new copies, which the caller
 * may transfer away.
 */
export function playbackSamples(buffer: SampleSource) {
	const shared = canShare();
	const cached = shared ? cache.get(buffer) : undefined;
	if (cached) return { shared, channels: cached };
	const channels = Array.from(
		{ length: buffer.numberOfChannels },
		(_, channel) => {
			const data = buffer.getChannelData(channel);
			if (!shared) return data.slice();
			const copy = new Float32Array(new SharedArrayBuffer(data.byteLength));
			copy.set(data);
			return copy;
		},
	);
	if (shared) cache.set(buffer, channels as Float32Array<SharedArrayBuffer>[]);
	return { shared, channels };
}

/** Makes the shared copy ahead of time, so the first switch doesn't wait. */
export function prepareSamples(buffer: SampleSource) {
	if (canShare()) playbackSamples(buffer);
}
