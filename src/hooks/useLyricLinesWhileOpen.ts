import { type Atom, atom, useAtomValue, useStore } from "jotai";
import { lyricLinesAtom } from "$/states/main.ts";
import type { TTMLLyric } from "$/types/ttml.ts";

const idleAtom = atom(null);

/**
 * An atom's value for a dialog that only needs it while open.
 *
 * The lyric document and the selection change on every sync key press, so a
 * closed dialog that subscribes to them re-renders on each one. While closed
 * this reads the current value without subscribing; opening subscribes again.
 */
export function useAtomValueWhileOpen<T>(source: Atom<T>, open: boolean): T {
	const store = useStore();
	const live = useAtomValue<T | null>(open ? source : idleAtom);
	return open ? (live as T) : store.get(source);
}

export function useLyricLinesWhileOpen(open: boolean): TTMLLyric {
	return useAtomValueWhileOpen(lyricLinesAtom, open);
}
