/* When the palette greys out Pull and Copy. */
import { type Atom, atom } from "jotai";
import {
	cmdTranscribeCopy,
	cmdTranscribePull,
	cmdTranscribeSingers,
} from "$/modules/keyboard/commands";
import { lyricLinesAtom } from "$/states/main";

export const hasLyricsToPullAtom = atom((get) =>
	get(lyricLinesAtom).lyricLines.some((line) =>
		line.words.some((word) => word.word.trim()),
	),
);

/** Written by the Transcribe tab, which holds the text. */
export const hasTranscriptTextAtom = atom(false);

/** Written by the Transcribe tab too. */
export const singerCountAtom = atom(0);
/** Lyrics are only pulled into the original. */
export const originalViewAtom = atom(true);

export const TRANSCRIBE_ENABLED_ATOMS: ReadonlyMap<
	string,
	Atom<boolean>
> = new Map<string, Atom<boolean>>([
	[
		cmdTranscribePull.id,
		atom((get) => get(originalViewAtom) && get(hasLyricsToPullAtom)),
	],
	[cmdTranscribeCopy.id, hasTranscriptTextAtom],
	...cmdTranscribeSingers.map((command, index): [string, Atom<boolean>] => [
		command.id,
		atom((get) => get(singerCountAtom) > index),
	]),
]);
