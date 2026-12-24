/* When the palette greys out Pull and Copy. */
import { type Atom, atom } from "jotai";
import {
	cmdTranscribeAlsoSingers,
	cmdTranscribeCopy,
	cmdTranscribePull,
	cmdTranscribeRomanize,
	cmdTranscribeSingers,
} from "$/modules/keyboard/commands";
import { lyricLinesAtom } from "$/states/main";
import type { TranscriptView } from "./logic/transcript-store";

export const hasLyricsToPullAtom = atom((get) =>
	get(lyricLinesAtom).lyricLines.some((line) =>
		line.words.some((word) => word.word.trim()),
	),
);

/** Written by the Transcribe tab, which holds the text. */
export const hasTranscriptTextAtom = atom(false);
/** Romanize reads the original, whatever the shown text holds. */
export const hasOriginalTextAtom = atom(false);

/** Written by the Transcribe tab too. */
export const singerCountAtom = atom(0);
/** Which text the Transcribe tab shows. Written by the tab. */
export const transcriptViewAtom = atom<TranscriptView>("original");
/** Lyrics are only pulled into the original. */
export const originalViewAtom = atom(
	(get) => get(transcriptViewAtom) === "original",
);

export const TRANSCRIBE_ENABLED_ATOMS: ReadonlyMap<
	string,
	Atom<boolean>
> = new Map<string, Atom<boolean>>([
	[
		cmdTranscribePull.id,
		atom((get) => get(originalViewAtom) && get(hasLyricsToPullAtom)),
	],
	[
		cmdTranscribeRomanize.id,
		atom(
			(get) =>
				get(transcriptViewAtom) === "romanization" && get(hasOriginalTextAtom),
		),
	],
	[cmdTranscribeCopy.id, hasTranscriptTextAtom],
	...[...cmdTranscribeSingers, ...cmdTranscribeAlsoSingers].map(
		(command, index): [string, Atom<boolean>] => [
			command.id,
			atom((get) => get(singerCountAtom) > index % cmdTranscribeSingers.length),
		],
	),
]);
