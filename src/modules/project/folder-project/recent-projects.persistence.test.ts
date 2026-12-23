import { afterEach, describe, expect, it, vi } from "vitest";

const { exists } = vi.hoisted(() => ({ exists: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/api/path", () => ({ join: vi.fn() }));
vi.mock("@tauri-apps/plugin-fs", () => ({ exists }));
vi.mock("$/utils/logging.ts", () => ({ error: vi.fn() }));
vi.mock("./manifest", () => ({ isSafeProjectFileName: () => true }));

import {
	getRecentProjectFileStatus,
	getRecentProjects,
	isSameProjectDir,
	RECENT_PROJECTS_STORAGE_KEY,
	relocateRecentProject,
	removeRecentProject,
	saveRecentProjectsSync,
	upsertRecentProject,
} from "./recent-projects";
import type { RecentProjectEntry } from "./types";

const recent = (
	dir: string,
	name = "Song",
	lastOpened = 1,
): RecentProjectEntry => ({
	dir,
	name,
	audioFile: `${name}.mp3`,
	lyricFile: `${name}.ttml`,
	lastOpened,
	updatedAt: lastOpened,
});

const storage = new Map<string, string>();

Object.defineProperty(globalThis, "localStorage", {
	configurable: true,
	value: {
		getItem: (key: string) => storage.get(key) ?? null,
		setItem: (key: string, value: string) => storage.set(key, value),
	},
});

afterEach(() => {
	storage.clear();
	vi.clearAllMocks();
});

describe("getRecentProjects", () => {
	it("keeps a recent project when its status check is unavailable", async () => {
		storage.set(
			RECENT_PROJECTS_STORAGE_KEY,
			JSON.stringify([
				{
					dir: "C:/Projects/Song",
					name: "Song",
					audioFile: "audio.mp3",
					lyricFile: "lyric.ttml",
					lastOpened: 1,
				},
			]),
		);
		exists.mockResolvedValue(false);

		await expect(getRecentProjects()).resolves.toHaveLength(1);
	});

	it("reports an unknown status instead of missing when the check is denied", async () => {
		exists.mockRejectedValue(new Error("permission denied"));

		await expect(
			getRecentProjectFileStatus({
				dir: "C:/Projects/Song",
				name: "Song",
				audioFile: "audio.mp3",
				lyricFile: "lyric.ttml",
				lastOpened: 1,
			}),
		).resolves.toBeNull();
	});
});

describe("isSameProjectDir", () => {
	it("ignores separators, trailing slashes and Windows casing", () => {
		expect(isSameProjectDir("C:\\Music\\Song\\", "c:/music/song")).toBe(true);
		expect(
			isSameProjectDir("//Server/Share/Song", "//server/share/song/"),
		).toBe(true);
	});

	it("keeps case significant outside Windows paths", () => {
		expect(isSameProjectDir("/home/me/Song", "/home/me/song")).toBe(false);
	});
});

describe("relocateRecentProject", () => {
	it("keeps the entry in place and preserves when it was last opened", async () => {
		saveRecentProjectsSync([
			recent("C:/Projects/First", "First", 10),
			recent("C:/Projects/Moved", "Moved", 20),
			recent("C:/Projects/Last", "Last", 30),
		]);

		const relocated = await relocateRecentProject(
			"C:/Projects/Moved",
			"D:/Archive/Moved",
			{
				name: "Moved again",
				audioFile: "new-audio.flac",
				lyricFile: "new-lyric.ttml",
				updatedAt: 40,
			},
		);

		expect(relocated).toMatchObject({
			dir: "D:/Archive/Moved",
			name: "Moved again",
			audioFile: "new-audio.flac",
			lyricFile: "new-lyric.ttml",
			lastOpened: 20,
			updatedAt: 40,
		});
		const list = await getRecentProjects();
		expect(list.map((p) => p.dir)).toEqual([
			"C:/Projects/First",
			"D:/Archive/Moved",
			"C:/Projects/Last",
		]);
	});

	it("removes an older duplicate of the new folder", async () => {
		saveRecentProjectsSync([
			recent("C:/Projects/Moved", "Moved", 10),
			recent("C:/Projects/Other", "Other", 20),
			recent("D:/Archive/Moved", "Old copy", 30),
		]);

		const relocated = await relocateRecentProject(
			"C:/Projects/Moved",
			"D:/Archive/Moved",
			{
				name: "Moved again",
				audioFile: "audio.mp3",
				lyricFile: "lyric.ttml",
			},
		);

		expect(relocated?.lastOpened).toBe(10);
		const list = await getRecentProjects();
		expect(list.map((p) => p.name)).toEqual(["Moved again", "Other"]);
	});

	it("does nothing when the entry is not listed", async () => {
		await expect(
			relocateRecentProject("C:/Projects/Missing", "D:/Elsewhere", {
				name: "Song",
				audioFile: "audio.mp3",
				lyricFile: "lyric.ttml",
			}),
		).resolves.toBeNull();
		await expect(getRecentProjects()).resolves.toEqual([]);
	});

	it("removes multiple separator or casing duplicates of the new folder", async () => {
		saveRecentProjectsSync([
			recent("C:/Projects/Moved", "Moved", 10),
			recent("d:\\archive\\moved\\", "Dup 1", 20),
			recent("C:/Projects/Other", "Other", 30),
			recent("D:/Archive/Moved/", "Dup 2", 40),
		]);

		await relocateRecentProject("C:/Projects/Moved", "D:/Archive/Moved", {
			name: "Moved again",
			audioFile: "audio.mp3",
			lyricFile: "lyric.ttml",
		});

		const list = await getRecentProjects();
		expect(list.map((p) => p.name)).toEqual(["Moved again", "Other"]);
	});
});

describe("upsertRecentProject and removeRecentProject", () => {
	it("deduplicates entries across Windows separators, trailing slashes and casing", async () => {
		saveRecentProjectsSync([recent("C:\\Projects\\Song\\", "Old", 10)]);

		await upsertRecentProject(recent("c:/projects/song", "Updated", 20));

		const list = await getRecentProjects();
		expect(list).toHaveLength(1);
		expect(list[0].name).toBe("Updated");
		expect(list[0].dir).toBe("c:/projects/song");
	});

	it("removes matching entries regardless of separators, trailing slashes and casing", async () => {
		saveRecentProjectsSync([
			recent("C:\\Projects\\Song\\", "Song", 10),
			recent("C:/Projects/Keep", "Keep", 20),
		]);

		await removeRecentProject("c:/projects/song");

		const list = await getRecentProjects();
		expect(list.map((p) => p.name)).toEqual(["Keep"]);
	});
});
