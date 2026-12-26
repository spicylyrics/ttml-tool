type ChannelSource = Pick<
	AudioBuffer,
	"numberOfChannels" | "length" | "getChannelData"
>;

/**
 * Every channel averaged into one, for drawing. Reading only the first channel
 * leaves audio that sits on the right invisible. A mono source comes back
 * without a copy, so copy it before handing it to anything that takes ownership.
 */
export function monoMix(source: ChannelSource): Float32Array {
	const first = source.getChannelData(0);
	if (source.numberOfChannels < 2) return first;
	const mix = new Float32Array(first);
	for (let channel = 1; channel < source.numberOfChannels; channel++) {
		const data = source.getChannelData(channel);
		for (let i = 0; i < mix.length; i++) mix[i] += data[i];
	}
	for (let i = 0; i < mix.length; i++) mix[i] /= source.numberOfChannels;
	return mix;
}
