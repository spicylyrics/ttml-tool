import type { useStore } from "jotai";
import {
	pendingAudioFileAtom,
	pendingAudioPathAtom,
} from "$/modules/project/folder-project/state";
import {
	autosaveIntervalAtom,
	autosaveLimitAtom,
} from "$/modules/settings/states";
import {
	isDirtyAtom,
	lyricLinesAtom,
	projectIdAtom,
	saveFileNameAtom,
} from "$/states/main";
import { autoSaveProject } from "./autosave";

/**
 * Installing an update closes the app without the unsaved changes prompt, and
 * autosave waits for a pause in editing (or is off). This keeps the session and
 * marks it, so the updated app brings it back by itself. Rejects when the work
 * couldn't be stored, in which case the app must not close.
 */
export async function saveSessionBeforeUpdate(
	store: ReturnType<typeof useStore>,
): Promise<void> {
	// Fields in the editor only save when they lose focus.
	if (document.activeElement instanceof HTMLElement) {
		document.activeElement.blur();
	}
	if (!store.get(isDirtyAtom)) return;
	await autoSaveProject(
		store.get(projectIdAtom),
		store.get(lyricLinesAtom),
		store.get(autosaveLimitAtom),
		store.get(autosaveIntervalAtom) * 60 * 1000,
		{
			fileName: store.get(saveFileNameAtom),
			audioPath: store.get(pendingAudioPathAtom),
			audioName: store.get(pendingAudioFileAtom)?.name,
			restoreAfterUpdate: true,
		},
	);
}
