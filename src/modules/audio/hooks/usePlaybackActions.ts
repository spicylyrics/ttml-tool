import { useStore } from "jotai";
import { useMemo, useState } from "react";
import { audioEngine } from "$/modules/audio/audio-engine";
import {
	playbackRateAtom,
	seekStepAtom,
	volumeAtom,
} from "$/modules/audio/states";
import { stepPlaybackRate } from "$/modules/audio/utils/playback-rate";
import {
	createRepeatThrottle,
	seekTarget,
} from "$/modules/audio/utils/seek-step";

/** What the playback shortcuts do, wherever they're pressed. */
export function usePlaybackActions() {
	const store = useStore();
	// Holding a seek key keeps seeking, throttled so it stays steerable.
	const [acceptSeek] = useState(() => createRepeatThrottle());
	return useMemo(() => {
		type Press = Parameters<typeof acceptSeek>[0];
		const seek = (direction: 1 | -1, press: Press) => {
			if (!acceptSeek(press)) return;
			audioEngine.seekMusic(
				seekTarget(
					audioEngine.musicCurrentTime,
					store.get(seekStepAtom),
					direction,
					audioEngine.musicDuration,
				),
			);
		};
		return {
			playPause: () => {
				if (audioEngine.musicPlaying) audioEngine.pauseMusic();
				else audioEngine.resumeOrSeekMusic();
			},
			seekBackward: (press: Press) => seek(-1, press),
			seekForward: (press: Press) => seek(1, press),
			volumeUp: () => store.set(volumeAtom, (v) => Math.min(1, v + 0.1)),
			volumeDown: () => store.set(volumeAtom, (v) => Math.max(0, v - 0.1)),
			slower: () => store.set(playbackRateAtom, (v) => stepPlaybackRate(v, -1)),
			faster: () => store.set(playbackRateAtom, (v) => stepPlaybackRate(v, 1)),
			resetSpeed: () => store.set(playbackRateAtom, 1),
			toggleVocals: () => audioEngine.toggleVocals(),
		};
	}, [store, acceptSeek]);
}
