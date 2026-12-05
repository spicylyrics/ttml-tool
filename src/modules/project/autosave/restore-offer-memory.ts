import type { ProjectInfo } from "$/modules/project/autosave/autosave";

/** How many times the same autosave may be offered before the offer stops. */
export const MAX_RESTORE_OFFERS = 2;

const STORAGE_KEY = "restoreOfferSeen";

interface OfferRecord {
	id: string;
	lastModified: number;
	shows: number;
}

type Offered = Pick<ProjectInfo, "id" | "lastModified">;

function readRecord(): OfferRecord | undefined {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return undefined;
		const value = JSON.parse(raw) as Partial<OfferRecord> | null;
		if (
			typeof value?.id === "string" &&
			typeof value.lastModified === "number" &&
			typeof value.shows === "number"
		) {
			return value as OfferRecord;
		}
	} catch {
		// Unreadable storage counts as never offered.
	}
	return undefined;
}

function sameAutosave(record: OfferRecord, project: Offered) {
	return (
		record.id === project.id && record.lastModified === project.lastModified
	);
}

/**
 * An autosave is the same one until its work changes: new edits bump
 * `lastModified`, and a different project has another id. A new autosave
 * starts again at zero offers.
 */
export function shouldOfferRestore(project: Offered): boolean {
	const record = readRecord();
	if (!record || !sameAutosave(record, project)) return true;
	return record.shows < MAX_RESTORE_OFFERS;
}

/** Counts one showing of the offer, however it ends (closed, ignored or timed out). */
export function recordRestoreOffer(project: Offered): void {
	const record = readRecord();
	const shows = record && sameAutosave(record, project) ? record.shows : 0;
	try {
		localStorage.setItem(
			STORAGE_KEY,
			JSON.stringify({
				id: project.id,
				lastModified: project.lastModified,
				shows: shows + 1,
			} satisfies OfferRecord),
		);
	} catch {
		// Without storage the offer simply keeps its old behavior.
	}
}
