import { atom } from "jotai";
import type { LineTimingSnapshot } from "../utils/line-timing";

export const draggingIdAtom = atom("");
export const lineDragAtom = atom<{
	id: string;
	/** Set when the drag started on a section's divider: the whole section moves. */
	sectionId?: string;
	pointerId: number;
	startX: number;
	startY: number;
	isDragging: boolean;
} | null>(null);
export const lastLineDragEndAtom = atom(0);
export const globalEnableInsertAtom = atom(false);
export const timingCopyPlacementAtom = atom<{
	sourceLineIds: string[];
	snapshots: LineTimingSnapshot[];
} | null>(null);
/**
 * Text typed into a line's "Insert word" field but not added yet, by line ID.
 * The list unmounts lines scrolled far away, which would lose it.
 */
export const insertWordDrafts = new Map<string, string>();
