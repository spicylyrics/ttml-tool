import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import type { FollowMode } from "../utils/follow-playhead";

export type FollowStyle = Exclude<FollowMode, "off">;

/** The toolbar toggle, its shortcut and the Preferences switch flip this. */
export const spectrogramFollowOnAtom = atomWithStorage(
	"settings_spectrogramFollowOn",
	true,
);

export const spectrogramFollowStyleAtom = atomWithStorage<FollowStyle>(
	"settings_spectrogramFollowStyle",
	"page",
);

/** Continuous following is active right now, so zooming anchors on the playhead. */
export const spectrogramFollowEngagedAtom = atom(false);

/**
 * The playhead is being dragged on the spectrogram. The drag puts the playhead
 * under the pointer whenever the view scrolls, so following must not scroll the
 * view to the playhead meanwhile: the two would chase each other through the
 * song.
 */
export const spectrogramScrubbingAtom = atom(false);

export const spectrogramFollowModeAtom = atom<FollowMode>((get) =>
	get(spectrogramFollowOnAtom) ? get(spectrogramFollowStyleAtom) : "off",
);
