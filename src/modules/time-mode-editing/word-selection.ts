import type { LyricLine } from "$/types/ttml";

/**
 * Shift+click in Time mode: the words from the sync cursor (the first
 * selected word) to `targetId`, gaps included so a combine keeps the text
 * whole. The cursor stays first, so the sync keys carry on from it. Null when
 * the cursor isn't on `line`, so the click selects one word as usual.
 */
export function extendWordSelection(
	line: LyricLine,
	selected: ReadonlySet<string>,
	targetId: string,
): string[] | null {
	const [anchorId] = selected;
	const anchor = line.words.findIndex((word) => word.id === anchorId);
	const target = line.words.findIndex((word) => word.id === targetId);
	if (anchor === -1 || target === -1) return null;
	const from = Math.min(anchor, target);
	const to = Math.max(anchor, target);
	return [
		anchorId,
		...line.words
			.slice(from, to + 1)
			.map((word) => word.id)
			.filter((id) => id !== anchorId),
	];
}
