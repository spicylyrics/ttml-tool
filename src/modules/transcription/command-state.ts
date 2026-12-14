/* When the palette greys out Pull and Copy. */
import { type Atom, atom } from "jotai";
import {
	cmdTranscribeCopy,
	cmdTranscribePull,
} from "$/modules/keyboard/commands";
import { lyricLinesAtom } from "$/states/main";

export const hasLyricsToPullAtom = atom((get) =>
	get(lyricLinesAtom).lyricLines.some((line) =>
		line.words.some((word) => word.word.trim()),
	),
);

/** Written by the Transcribe tab, which holds the text. */
export const hasTranscriptTextAtom = atom(false);

export const TRANSCRIBE_ENABLED_ATOMS: ReadonlyMap<
	string,
	Atom<boolean>
> = new Map([
	[cmdTranscribePull.id, hasLyricsToPullAtom],
	[cmdTranscribeCopy.id, hasTranscriptTextAtom],
]);
