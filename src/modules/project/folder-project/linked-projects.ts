import { isTauri } from "@tauri-apps/api/core";
import { appDataDir, join } from "@tauri-apps/api/path";
import { readDir, readTextFile, remove } from "@tauri-apps/plugin-fs";
import { error as logError } from "$/utils/logging";
import { assertSafePath, isProjectManifest } from "./manifest";
import { moveToOldFolder, OLD_FILES_DIRNAME } from "./old-files";
import { removeRecentProject } from "./recent-projects";
import {
	LINKED_PROJECTS_DIRNAME,
	type LinkedProjectFiles,
	PROJECT_MANIFEST_FILENAME,
	type ProjectManifest,
} from "./types";

export interface LinkedProjectEntry {
	dir: string;
	manifest: ProjectManifest & { linked: LinkedProjectFiles };
}

export async function getLinkedProjectsRoot(): Promise<string> {
	return join(await appDataDir(), LINKED_PROJECTS_DIRNAME);
}

export async function getLinkedProjectDir(projectId: string): Promise<string> {
	return assertSafePath(await getLinkedProjectsRoot(), projectId);
}

export async function listLinkedProjects(): Promise<LinkedProjectEntry[]> {
	if (!isTauri()) return [];
	const root = await getLinkedProjectsRoot();
	let entries: Awaited<ReturnType<typeof readDir>>;
	try {
		entries = await readDir(root);
	} catch {
		return [];
	}
	const results: LinkedProjectEntry[] = [];
	for (const entry of entries) {
		if (!entry.isDirectory || entry.name === OLD_FILES_DIRNAME) continue;
		try {
			const dir = assertSafePath(root, entry.name);
			const parsed: unknown = JSON.parse(
				await readTextFile(assertSafePath(dir, PROJECT_MANIFEST_FILENAME)),
			);
			if (isProjectManifest(parsed) && parsed.linked) {
				results.push({ dir, manifest: { ...parsed, linked: parsed.linked } });
			}
		} catch (e) {
			logError(`Skipped unreadable linked project: ${entry.name}`, e);
		}
	}
	return results.sort(
		(a, b) => (b.manifest.updatedAt ?? 0) - (a.manifest.updatedAt ?? 0),
	);
}

function normalizeDir(dir: string): string {
	return dir.replace(/\\/g, "/").replace(/\/+$/, "");
}

/**
 * Linked manifests point at absolute paths, so only trust them in folders the
 * app created itself. A shared folder's project.json must never redirect saves.
 */
export async function isLinkedProjectDir(dir: string): Promise<boolean> {
	const normalized = normalizeDir(dir);
	const name = normalized.slice(normalized.lastIndexOf("/") + 1);
	try {
		return assertSafePath(await getLinkedProjectsRoot(), name) === normalized;
	} catch {
		return false;
	}
}

/**
 * Drops a linked project from the app. Its app-data folder (manifest and the
 * original TTML backup) is deleted, or with `keepFiles` moved into
 * `projects/old/<date time>/`. The linked TTML and audio are never touched.
 */
export async function removeLinkedProject(
	dir: string,
	{ keepFiles = false }: { keepFiles?: boolean } = {},
): Promise<void> {
	if (!(await isLinkedProjectDir(dir))) {
		throw new Error(`Not a linked project folder: ${dir}`);
	}
	const normalized = normalizeDir(dir);
	if (keepFiles) {
		await moveToOldFolder(
			await getLinkedProjectsRoot(),
			normalized.slice(normalized.lastIndexOf("/") + 1),
		);
	} else {
		await remove(normalized, { recursive: true });
	}
	await removeRecentProject(dir);
}
