import { atomWithStorage } from "jotai/utils";

/** Give overlapping lines their own rows in the spectrogram. */
export const spectrogramLanesEnabledAtom = atomWithStorage<boolean>(
	"settings_spectrogramLanes",
	true,
);
