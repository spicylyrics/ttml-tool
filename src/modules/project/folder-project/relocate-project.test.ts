import { createStore } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const tauriState = vi.hoisted(() => ({ desktop: true }));
const fs = vi.hoisted(() => ({
	stat: vi.fn(),
	readTextFile: vi.fn(),
}));
const toast = vi.hoisted(() => ({
	error: vi.fn(),
	success: vi.fn(),
}));
const folderSync = vi.hoisted(() => ({
	resolveManifestFiles: vi.fn(),
}));
const recent = vi.hoisted(() => ({
	isSameProjectDir: (a: string, b: string) => {
		const norm = (v: string) =>
			v.replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
		return norm(a) === norm(b);
	},
	relocateRecentProject: vi.fn(),
}));
const workspace = vi.hoisted(() => ({
	pickProjectFolder: vi.fn(),
	rememberProjectWorkspace: vi.fn(async () => undefined),
}));

vi.mock("@tauri-apps/api/core", () => ({
	isTauri: () => tauriState.desktop,
}));
vi.mock("@tauri-apps/plugin-fs", () => fs);
vi.mock("react-toastify", () => ({ toast }));
vi.mock("$/utils/logging", () => ({ log: vi.fn(), error: vi.fn() }));
vi.mock("./project-folder-sync", () => folderSync);
vi.mock("./recent-projects", () => recent);
vi.mock("./workspace", () => workspace);

import { saveFileNameAtom } from "$/states/main";
import { relocateRecentProjectFlow } from "./relocate-project";
import { activeProjectDirAtom, activeProjectManifestAtom } from "./state";
import type { ProjectManifest } from "./types";

const t = (key: string, fallback?: string) => fallback ?? key;

function makeManifest(
	overrides: Partial<ProjectManifest> = {},
): ProjectManifest {
	return {
		version: 1,
		projectId: "proj-1",
		name: "Song",
		audioFile: "song.mp3",
		lyricFile: "song.ttml",
		createdAt: 1,
		updatedAt: 2,
		...overrides,
	};
}

describe("relocateRecentProjectFlow", () => {
	beforeEach(() => {
		tauriState.desktop = true;
		vi.clearAllMocks();
	});

	it("returns false immediately outside the desktop app", async () => {
		tauriState.desktop = false;
		const store = createStore();

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(workspace.pickProjectFolder).not.toHaveBeenCalled();
	});

	it("returns false when cancelled or the same folder is picked", async () => {
		const store = createStore();
		workspace.pickProjectFolder.mockResolvedValueOnce(null);
		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);

		workspace.pickProjectFolder.mockResolvedValueOnce("c:\\projects\\song\\");
		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(fs.stat).not.toHaveBeenCalled();
	});

	it("rejects folders without a valid non-linked manifest", async () => {
		const store = createStore();
		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Moved/Song");
		fs.stat.mockRejectedValueOnce(new Error("not found"));

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(toast.error).toHaveBeenCalledWith(
			"That folder does not contain a valid project",
		);

		vi.clearAllMocks();
		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Moved/Linked");
		fs.stat.mockResolvedValueOnce({ isFile: true, size: 128 });
		fs.readTextFile.mockResolvedValueOnce(
			JSON.stringify(
				makeManifest({
					linked: { audioPath: "D:/a.mp3", lyricPath: "D:/l.ttml" },
				}),
			),
		);

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(toast.error).toHaveBeenCalledWith(
			"That folder does not contain a valid project",
		);
	});

	it("rejects folders belonging to a different project on disk or in active state", async () => {
		const store = createStore();
		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Other/Song");
		fs.stat
			.mockResolvedValueOnce({ isFile: true, size: 128 })
			.mockResolvedValueOnce({ isFile: true, size: 128 });
		fs.readTextFile
			.mockResolvedValueOnce(
				JSON.stringify(makeManifest({ projectId: "proj-2" })),
			)
			.mockResolvedValueOnce(
				JSON.stringify(makeManifest({ projectId: "proj-1" })),
			);

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(toast.error).toHaveBeenCalledWith(
			"That folder belongs to a different project",
		);

		vi.clearAllMocks();
		store.set(activeProjectDirAtom, "C:/Projects/Song");
		store.set(activeProjectManifestAtom, makeManifest({ projectId: "proj-1" }));
		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Other/Song");
		fs.stat
			.mockResolvedValueOnce({ isFile: true, size: 128 })
			.mockRejectedValueOnce(new Error("old folder already moved"));
		fs.readTextFile.mockResolvedValueOnce(
			JSON.stringify(makeManifest({ projectId: "proj-2" })),
		);

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(toast.error).toHaveBeenCalledWith(
			"That folder belongs to a different project",
		);
	});

	it("errors when the recent entry cannot be updated", async () => {
		const store = createStore();
		const nextManifest = makeManifest({ updatedAt: 50 });
		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Moved/Song");
		fs.stat
			.mockResolvedValueOnce({ isFile: true, size: 128 })
			.mockRejectedValueOnce(new Error("gone"));
		fs.readTextFile.mockResolvedValueOnce(JSON.stringify(nextManifest));
		folderSync.resolveManifestFiles.mockResolvedValueOnce(nextManifest);
		recent.relocateRecentProject.mockResolvedValueOnce(null);

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Song"),
		).resolves.toBe(false);
		expect(toast.error).toHaveBeenCalledWith("Could not relocate the project");
		expect(toast.success).not.toHaveBeenCalled();
	});

	it("updates active project atoms and workspace when relocating the active project", async () => {
		const store = createStore();
		const oldManifest = makeManifest({
			name: "Old Song",
			lyricFile: "old.ttml",
		});
		const resolvedManifest = makeManifest({
			name: "Moved Song",
			audioFile: "moved.flac",
			lyricFile: "moved.ttml",
			updatedAt: 99,
		});
		store.set(activeProjectDirAtom, "C:/Projects/Song");
		store.set(activeProjectManifestAtom, oldManifest);
		store.set(saveFileNameAtom, "old.ttml");

		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Moved/Song");
		fs.stat
			.mockResolvedValueOnce({ isFile: true, size: 128 })
			.mockRejectedValueOnce(new Error("gone"));
		fs.readTextFile.mockResolvedValueOnce(JSON.stringify(resolvedManifest));
		folderSync.resolveManifestFiles.mockResolvedValueOnce(resolvedManifest);
		recent.relocateRecentProject.mockResolvedValueOnce({
			dir: "D:/Moved/Song",
			name: resolvedManifest.name,
			audioFile: resolvedManifest.audioFile,
			lyricFile: resolvedManifest.lyricFile,
			lastOpened: 1,
			updatedAt: 99,
		});

		await expect(
			relocateRecentProjectFlow(store, t, "c:\\projects\\song\\"),
		).resolves.toBe(true);

		expect(store.get(activeProjectDirAtom)).toBe("D:/Moved/Song");
		expect(store.get(activeProjectManifestAtom)).toEqual(resolvedManifest);
		expect(store.get(saveFileNameAtom)).toBe("moved.ttml");
		expect(workspace.rememberProjectWorkspace).toHaveBeenCalledWith(
			store,
			"D:/Moved/Song",
		);
		expect(toast.success).toHaveBeenCalledWith("Project folder updated");
	});

	it("leaves active project atoms untouched when relocating an inactive entry", async () => {
		const store = createStore();
		const activeManifest = makeManifest({
			projectId: "active-id",
			name: "Open",
		});
		const relocatedManifest = makeManifest({
			projectId: "other-id",
			name: "Other",
		});
		store.set(activeProjectDirAtom, "C:/Projects/Open");
		store.set(activeProjectManifestAtom, activeManifest);
		store.set(saveFileNameAtom, "open.ttml");

		workspace.pickProjectFolder.mockResolvedValueOnce("D:/Moved/Other");
		fs.stat
			.mockResolvedValueOnce({ isFile: true, size: 128 })
			.mockRejectedValueOnce(new Error("gone"));
		fs.readTextFile.mockResolvedValueOnce(JSON.stringify(relocatedManifest));
		folderSync.resolveManifestFiles.mockResolvedValueOnce(relocatedManifest);
		recent.relocateRecentProject.mockResolvedValueOnce({
			dir: "D:/Moved/Other",
			name: relocatedManifest.name,
			audioFile: relocatedManifest.audioFile,
			lyricFile: relocatedManifest.lyricFile,
			lastOpened: 1,
			updatedAt: 2,
		});

		await expect(
			relocateRecentProjectFlow(store, t, "C:/Projects/Other"),
		).resolves.toBe(true);

		expect(store.get(activeProjectDirAtom)).toBe("C:/Projects/Open");
		expect(store.get(activeProjectManifestAtom)).toEqual(activeManifest);
		expect(store.get(saveFileNameAtom)).toBe("open.ttml");
		expect(workspace.rememberProjectWorkspace).not.toHaveBeenCalled();
	});
});
