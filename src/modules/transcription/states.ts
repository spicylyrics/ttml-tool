import { atomWithStorage } from "jotai/utils";

/** Feature flag: shows the Transcribe tab before Edit, Time and Preview. Off by default. */
export const transcriptionModeEnabledAtom = atomWithStorage(
	"transcriptionMode.enabled",
	false,
	undefined,
	{ getOnInit: true },
);
