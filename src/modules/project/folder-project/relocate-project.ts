import { isTauri } from "@tauri-apps/api/core";
import { readTextFile, stat } from "@tauri-apps/plugin-fs";
import type { getDefaultStore } from "jotai";
import { toast } from "react-toastify";
import { saveFileNameAtom } from "$/states/main";
import { log, error as logError } from "$/utils/logging";
import { assertSafePath, isProjectManifest } from "./manifest";
import { resolveManifestFiles } from "./project-folder-sync";
import { isSameProjectDir, relocateRecentProject } from "./recent-projects";
import { activeProjectDirAtom, activeProjectManifestAtom } from "./state";
import { PROJECT_MANIFEST_FILENAME, type ProjectManifest } from "./types";
import { pickProjectFolder, rememberProjectWorkspace } from "./workspace";

type Store = ReturnType<typeof getDefaultStore>;
type TFunc = (key: string, fallback?: string) => string;

async function readProjectManifest(
	dir: string,
): Promise<ProjectManifest | null> {
	try {
		const manifestPath = assertSafePath(dir, PROJECT_MANIFEST_FILENAME);
		const manifestStat = await stat(manifestPath);
		if (!manifestStat.isFile || manifestStat.size > 1024 * 1024) return null;
		const parsed: unknown = JSON.parse(await readTextFile(manifestPath));
		return isProjectManifest(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

/**
 * Repoints a recent project to a folder the user picks after moving it on
 * disk. Files are not moved here; the manifest of the new folder decides
 * which TTML and audio files the entry tracks.
 */
export async function relocateRecentProjectFlow(
	store: Store,
	t: TFunc,
	oldDir: string,
): Promise<boolean> {
	if (!isTauri()) return false;

	try {
		const newDir = await pickProjectFolder(
			t("dialog.openProject.title", "Select project folder"),
		);
		if (!newDir || isSameProjectDir(oldDir, newDir)) return false;

		const manifest = await readProjectManifest(newDir);
		if (!manifest || manifest.linked) {
			toast.error(
				t(
					"projectsDialog.relocateInvalid",
					"That folder does not contain a valid project",
				),
			);
			return false;
		}

		const activeManifest = store.get(activeProjectManifestAtom);
		const initialActiveDir = store.get(activeProjectDirAtom);
		const previous = await readProjectManifest(oldDir);
		const previousProjectId =
			previous?.projectId ??
			(initialActiveDir && isSameProjectDir(initialActiveDir, oldDir)
				? activeManifest?.projectId
				: undefined);
		if (
			previousProjectId &&
			manifest.projectId &&
			previousProjectId !== manifest.projectId
		) {
			toast.error(
				t(
					"projectsDialog.relocateDifferentProject",
					"That folder belongs to a different project",
				),
			);
			return false;
		}

		const resolved = await resolveManifestFiles(newDir, manifest);
		const relocated = await relocateRecentProject(oldDir, newDir, {
			name: resolved.name,
			audioFile: resolved.audioFile,
			lyricFile: resolved.lyricFile,
			updatedAt: resolved.updatedAt,
		});
		if (!relocated) {
			toast.error(
				t("projectsDialog.relocateFailed", "Could not relocate the project"),
			);
			return false;
		}

		const activeDir = store.get(activeProjectDirAtom);
		if (activeDir && isSameProjectDir(activeDir, oldDir)) {
			store.set(activeProjectDirAtom, newDir);
			store.set(activeProjectManifestAtom, resolved);
			store.set(saveFileNameAtom, resolved.lyricFile);
			await rememberProjectWorkspace(store, newDir);
		}

		toast.success(
			t("projectsDialog.relocateSuccess", "Project folder updated"),
		);
		log(`Relocated recent project: ${oldDir} -> ${newDir}`);
		return true;
	} catch (e) {
		logError("Failed to relocate recent project", e);
		toast.error(
			t("projectsDialog.relocateFailed", "Could not relocate the project"),
		);
		return false;
	}
}
