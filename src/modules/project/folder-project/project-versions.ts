import { isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { exists, mkdir, readDir, readTextFile } from "@tauri-apps/plugin-fs";
import type { getDefaultStore } from "jotai";
import { toast } from "react-toastify";
import { uid } from "uid";
import { audioEngine } from "$/modules/audio/audio-engine";
import { projectKeepOldFilesAtom } from "$/modules/settings/states";
import { isDirtyAtom } from "$/states/main";
import { lastFolder, rememberPick } from "$/utils/dialog-folders";
import { log, error as logError } from "$/utils/logging";
import { AUDIO_EXTS, readAudioFileAt } from "./audio-io";
import { assertSafePath, isProjectManifest } from "./manifest";
import { getMainProjectDir } from "./project-folder-sync";
import { toSafeFolderName } from "./project-naming";
import { moveToOldFolder, saveProject } from "./project-save";
import {
	activeProjectDirAtom,
	activeProjectManifestAtom,
	projectAudioFileAtom,
} from "./state";
import {
	PROJECT_MANIFEST_APP_ID,
	PROJECT_MANIFEST_FILENAME,
	type ProjectManifest,
} from "./types";

type Store = ReturnType<typeof getDefaultStore>;
type TFunc = (
	key: string,
	fallback?: string,
	options?: Record<string, unknown>,
) => string;

export interface ProjectVersionEntry {
	dir: string;
	name: string;
	/** Undefined for the main version. */
	variant?: string;
}

async function readManifestAt(dir: string): Promise<ProjectManifest | null> {
	try {
		const parsed = JSON.parse(
			await readTextFile(assertSafePath(dir, PROJECT_MANIFEST_FILENAME)),
		) as unknown;
		return isProjectManifest(parsed) ? parsed : null;
	} catch {
		return null;
	}
}

/** The main version first, then its alternates sorted by label. */
export async function listProjectVersions(
	activeDir: string,
	manifest: ProjectManifest,
): Promise<ProjectVersionEntry[]> {
	if (!isTauri() || manifest.linked) return [];
	const mainDir = getMainProjectDir(activeDir, manifest);
	const main = mainDir === activeDir ? manifest : await readManifestAt(mainDir);
	if (!main || main.variant) return [];

	let entries: Awaited<ReturnType<typeof readDir>> = [];
	try {
		entries = await readDir(mainDir);
	} catch {
		return [{ dir: mainDir, name: main.name }];
	}
	const alternates: ProjectVersionEntry[] = [];
	for (const entry of entries) {
		if (!entry.isDirectory || entry.name.startsWith(".")) continue;
		let dir: string;
		try {
			dir = assertSafePath(mainDir, entry.name);
		} catch {
			continue;
		}
		const alt = await readManifestAt(dir);
		if (alt?.variant && !alt.linked) {
			alternates.push({ dir, name: alt.name, variant: alt.variant });
		}
	}
	alternates.sort((a, b) => (a.variant ?? "").localeCompare(b.variant ?? ""));
	return [{ dir: mainDir, name: main.name }, ...alternates];
}

/**
 * Saves the open project, then saves a copy of its lyrics and audio as an
 * alternate version in `<main folder>/<label>/` and switches to that copy.
 */
export async function createProjectVersion(
	store: Store,
	t: TFunc,
	rawLabel: string,
): Promise<boolean> {
	const activeDir = store.get(activeProjectDirAtom);
	const manifest = store.get(activeProjectManifestAtom);
	if (!isTauri() || !activeDir || !manifest || manifest.linked) return false;

	const label = toSafeFolderName(rawLabel.trim());
	if (!label) {
		toast.error(
			t(
				"error.projectVersionInvalidName",
				"Enter a version name that can be used as a folder name",
			),
		);
		return false;
	}

	const mainDir = getMainProjectDir(activeDir, manifest);
	try {
		const taken = new Set(
			(await readDir(mainDir)).map((e) => e.name.toLowerCase()),
		);
		if (taken.has(label.toLowerCase())) {
			toast.error(
				t(
					"error.projectVersionExists",
					"A file or folder named {name} already exists in this project",
					{ name: label },
				),
			);
			return false;
		}
	} catch (e) {
		logError("Failed to list the project folder", e);
		toast.error(
			t(
				"error.folderProjectUnavailable",
				"The project folder is not accessible",
			),
		);
		return false;
	}

	if (store.get(isDirtyAtom) && !(await saveProject(store, t))) return false;

	const mainName = manifest.variant
		? ((await readManifestAt(mainDir))?.name ?? manifest.name)
		: manifest.name;
	const dir = assertSafePath(mainDir, label);
	const next: ProjectManifest = {
		version: 1,
		app: PROJECT_MANIFEST_APP_ID,
		projectId: uid(),
		name: `${mainName} (${label})`,
		nameEdited: true,
		variant: label,
		audioFile: "",
		lyricFile: "",
		createdAt: Date.now(),
		updatedAt: Date.now(),
	};

	try {
		await mkdir(dir, { recursive: false });
	} catch (e) {
		logError(`Failed to create version folder: ${dir}`, e);
		toast.error(
			t("error.projectVersionCreateFailed", "Failed to create the version"),
		);
		return false;
	}

	store.set(activeProjectDirAtom, dir);
	store.set(activeProjectManifestAtom, next);
	const saved = await saveProject(store, t);
	if (!saved) {
		store.set(activeProjectDirAtom, activeDir);
		store.set(activeProjectManifestAtom, manifest);
		return false;
	}
	log(`Created project version: ${next.name} (${dir})`);
	return true;
}

/**
 * Swaps the open project's audio for a file the user picks, then saves.
 * With "Keep old files" on, the previous audio goes to `old/<date time>/`;
 * otherwise it is replaced.
 */
export async function replaceProjectAudio(
	store: Store,
	t: TFunc,
): Promise<boolean> {
	const dir = store.get(activeProjectDirAtom);
	const manifest = store.get(activeProjectManifestAtom);
	if (!isTauri() || !dir || !manifest || manifest.linked) return false;

	const picked = await open({
		multiple: false,
		directory: false,
		title: t("dialog.replaceAudio.title", "Choose the new audio file"),
		filters: [{ name: "Audio", extensions: [...AUDIO_EXTS] }],
		defaultPath: lastFolder("loadAudio"),
	});
	if (!picked || typeof picked !== "string") return false;
	rememberPick("loadAudio", picked);

	const audio = await readAudioFileAt(picked).catch((e) => {
		logError(`Failed to read the new audio: ${picked}`, e);
		return null;
	});
	if (!audio) {
		toast.error(
			t(
				"error.folderProjectAudioReadFailed",
				"Failed to read project audio file",
			),
		);
		return false;
	}

	try {
		const old = manifest.audioFile;
		if (
			old &&
			store.get(projectKeepOldFilesAtom) === true &&
			(await exists(assertSafePath(dir, old)))
		) {
			await moveToOldFolder(dir, old);
		}
	} catch (e) {
		logError("Failed to keep the old audio file", e);
		toast.error(
			t("error.projectKeepOldFailed", "Could not move the old file to old"),
		);
		return false;
	}

	store.set(projectAudioFileAtom, audio);
	if (!(await saveProject(store, t))) return false;
	try {
		await audioEngine.loadMusic(audio);
	} catch (e) {
		logError("Failed to load the new audio", e);
	}
	log(`Replaced project audio with ${audio.name} (${dir})`);
	return true;
}
