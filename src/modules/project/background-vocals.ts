import type { createStore } from "jotai";
import {
	type BackgroundVocalsChoice,
	backgroundVocalsDialogAtom,
} from "$/states/dialogs";
import type { LyricLine } from "$/types/ttml";

/**
 * Background lines with no main line of their own: every one in a run of
 * several, and any that open the song. Without "Allow consecutive and
 * standalone background vocals" they aren't all exported as background.
 */
export function unattachedBackground(
	lines: readonly LyricLine[],
): Set<LyricLine> {
	const found = new Set<LyricLine>();
	for (let start = 0; start < lines.length; start++) {
		let end = start;
		while (end < lines.length && lines[end].isBG) end++;
		if (end > start && (start === 0 || end - start > 1))
			for (const line of lines.slice(start, end)) found.add(line);
		start = end;
	}
	return found;
}

/**
 * Asks what to do with background lines that have no main line of their own.
 * Resolves to the lines to import, or null when the user cancels.
 */
export async function resolveBackgroundVocals(
	store: ReturnType<typeof createStore>,
	lines: LyricLine[],
): Promise<LyricLine[] | null> {
	const unattached = unattachedBackground(lines);
	if (unattached.size === 0) return lines;
	// Another file can be dropped while this is asked. The older one is cancelled.
	const older = store.get(backgroundVocalsDialogAtom);
	if (older.open) older.onPick?.(null);
	const choice = await new Promise<BackgroundVocalsChoice | null>((resolve) =>
		store.set(backgroundVocalsDialogAtom, { open: true, onPick: resolve }),
	);
	if (choice !== "duet") return choice && lines;
	return lines.map((line) =>
		unattached.has(line) ? { ...line, isBG: false, isDuet: true } : line,
	);
}
