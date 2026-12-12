import { beforeEach, describe, expect, it, vi } from "vitest";

const atoms = vi.hoisted(() => ({
	activeProjectDirAtom: { name: "dir" },
	activeProjectManifestAtom: { name: "manifest" },
	isDirtyAtom: { name: "dirty" },
	lyricLinesAtom: { name: "lyric" },
	projectAudioFileAtom: { name: "audio" },
	projectKeepOldFilesAtom: { name: "keepOld" },
}));
const fs = vi.hoisted(() => ({
	files: new Map<string, string>(),
	dirs: new Map<string, { name: string; isDirectory: boolean }[]>(),
	mkdir: vi.fn(async () => undefined),
	exists: vi.fn(async () => true),
	readDir: vi.fn(async (dir: string) => fs.dirs.get(dir) ?? []),
	readTextFile: vi.fn(async (path: string) => {
		const text = fs.files.get(path);
		if (text === undefined) throw new Error(`missing ${path}`);
		return text;
	}),
}));
const save = vi.hoisted(() => ({
	saveProject: vi.fn(async () => true),
	moveToOldFolder: vi.fn(async () => "moved"),
}));
const picked = vi.hoisted(() => ({
	open: vi.fn(async () => "E:/Music/clean.flac" as string | null),
	audio: new File(["new"], "clean.flac") as File | null,
	loadMusic: vi.fn(async () => undefined),
}));
const toast = vi.hoisted(() => ({ error: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/plugin-fs", () => fs);
vi.mock("react-toastify", () => ({ toast }));
vi.mock("uid", () => ({ uid: () => "new-id" }));
vi.mock("$/states/main", () => ({
	isDirtyAtom: atoms.isDirtyAtom,
	lyricLinesAtom: atoms.lyricLinesAtom,
}));
vi.mock("$/utils/logging", () => ({ error: vi.fn(), log: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: picked.open }));
vi.mock("$/modules/audio/audio-engine", () => ({
	audioEngine: { loadMusic: picked.loadMusic },
}));
vi.mock("$/modules/settings/states", () => ({
	projectKeepOldFilesAtom: atoms.projectKeepOldFilesAtom,
}));
vi.mock("$/utils/dialog-folders", () => ({
	lastFolder: () => undefined,
	rememberPick: vi.fn(),
}));
vi.mock("./audio-io", () => ({
	AUDIO_EXTS: new Set(["flac"]),
	readAudioFileAt: async () => picked.audio,
}));
vi.mock("./recent-projects", () => ({
	removeRecentProject: vi.fn(),
	upsertRecentProject: vi.fn(),
}));
vi.mock("./project-save", () => save);
vi.mock("./state", () => atoms);

import { isProjectManifest } from "./manifest";
import { getMainProjectDir } from "./project-folder-sync";
import {
	createProjectVersion,
	groupByMainProject,
	listProjectVersions,
	listVersionsOfDir,
	replaceProjectAudio,
	versionAudioFile,
	versionsOfAll,
} from "./project-versions";
import type { ProjectManifest } from "./types";

const t = (_key: string, fallback?: string) => fallback ?? "";
const MAIN = "D:/TTML/Artist - Song";
const main: ProjectManifest = {
	version: 1,
	name: "Artist - Song",
	audioFile: "song.flac",
	lyricFile: "song.ttml",
	folderName: "Artist - Song",
};
const censored: ProjectManifest = {
	version: 1,
	name: "Artist - Song (Censored)",
	nameEdited: true,
	variant: "Censored",
	audioFile: "song.flac",
	lyricFile: "Artist - Song (Censored).ttml",
};

function addProject(dir: string, manifest: ProjectManifest) {
	fs.files.set(`${dir}/project.json`, JSON.stringify(manifest));
}

function makeStore(dir: string, manifest: ProjectManifest, dirty = false) {
	const values = new Map<unknown, unknown>([
		[atoms.activeProjectDirAtom, dir],
		[atoms.activeProjectManifestAtom, manifest],
		[atoms.isDirtyAtom, dirty],
	]);
	return {
		values,
		get: (atom: unknown) => values.get(atom),
		set: (atom: unknown, value: unknown) => values.set(atom, value),
	};
}

beforeEach(() => {
	vi.clearAllMocks();
	fs.files.clear();
	fs.dirs.clear();
	save.saveProject.mockResolvedValue(true);
	addProject(MAIN, main);
	addProject(`${MAIN}/Edited`, {
		...censored,
		name: "Edited",
		variant: "Edited",
	});
	addProject(`${MAIN}/Censored`, censored);
	addProject(`${MAIN}/Old copy`, { ...main, name: "Old copy" });
	fs.dirs.set(MAIN, [
		{ name: "song.flac", isDirectory: false },
		{ name: "Edited", isDirectory: true },
		{ name: "Censored", isDirectory: true },
		{ name: "Old copy", isDirectory: true },
		{ name: "Empty", isDirectory: true },
	]);
});

describe("project versions", () => {
	it("validates the variant label like a file name", () => {
		expect(isProjectManifest(censored)).toBe(true);
		expect(isProjectManifest({ ...censored, variant: "../up" })).toBe(false);
		expect(isProjectManifest({ ...censored, variant: 3 })).toBe(false);
	});

	it("finds the main folder from a version folder", () => {
		expect(getMainProjectDir(`${MAIN}/Censored`, censored)).toBe(MAIN);
		expect(getMainProjectDir(MAIN, main)).toBe(MAIN);
	});

	it("lists the main version first, then only real alternates by label", async () => {
		const expected = [
			{ dir: MAIN, name: "Artist - Song" },
			{
				dir: `${MAIN}/Censored`,
				name: "Artist - Song (Censored)",
				variant: "Censored",
			},
			{ dir: `${MAIN}/Edited`, name: "Edited", variant: "Edited" },
		];
		expect(await listProjectVersions(MAIN, main)).toEqual(expected);
		expect(await listProjectVersions(`${MAIN}/Censored`, censored)).toEqual(
			expected,
		);
	});

	it("saves a copy in a subfolder of the main project and opens it", async () => {
		const store = makeStore(`${MAIN}/Censored`, censored, true);
		const saved: { dir: unknown; manifest: unknown }[] = [];
		save.saveProject.mockImplementation(async () => {
			saved.push({
				dir: store.get(atoms.activeProjectDirAtom),
				manifest: store.get(atoms.activeProjectManifestAtom),
			});
			return true;
		});

		expect(await createProjectVersion(store as never, t, "  Sped up  ")).toBe(
			true,
		);

		// The unsaved edits go to the open version first, then the copy is saved.
		expect(saved[0].dir).toBe(`${MAIN}/Censored`);
		expect(fs.mkdir).toHaveBeenCalledWith(`${MAIN}/Sped up`, {
			recursive: false,
		});
		expect(saved[1]).toEqual({
			dir: `${MAIN}/Sped up`,
			manifest: expect.objectContaining({
				name: "Artist - Song (Sped up)",
				nameEdited: true,
				variant: "Sped up",
				projectId: "new-id",
			}),
		});
		expect(store.get(atoms.activeProjectDirAtom)).toBe(`${MAIN}/Sped up`);
	});

	it("names the version's audio like its TTML", async () => {
		const store = makeStore(MAIN, main);
		store.values.set(atoms.projectAudioFileAtom, new File(["a"], "song.flac"));
		let savedAudio: unknown;
		save.saveProject.mockImplementation(async () => {
			savedAudio = store.get(atoms.projectAudioFileAtom);
			return true;
		});
		expect(await createProjectVersion(store as never, t, "Clean")).toBe(true);
		expect((savedAudio as File).name).toBe("Artist - Song (Clean).flac");
	});

	it("keeps the open project's audio when saving the copy fails", async () => {
		const audio = new File(["a"], "song.flac");
		const store = makeStore(MAIN, main);
		store.values.set(atoms.projectAudioFileAtom, audio);
		save.saveProject.mockResolvedValue(false);
		expect(await createProjectVersion(store as never, t, "Clean")).toBe(false);
		expect(store.get(atoms.projectAudioFileAtom)).toBe(audio);
	});

	it("renames only the file name, keeping the extension and bytes", async () => {
		const audio = new File(["abc"], "Take 3.MP3", { type: "audio/mpeg" });
		const renamed = versionAudioFile(audio, "Song (Censored)");
		expect(renamed.name).toBe("Song (Censored).MP3");
		expect(renamed.type).toBe("audio/mpeg");
		expect(await renamed.text()).toBe("abc");
		const same = new File(["x"], "Song (Censored).flac");
		expect(versionAudioFile(same, "Song (Censored)")).toBe(same);
	});

	it("refuses a name already used in the project folder", async () => {
		const store = makeStore(MAIN, main);
		expect(await createProjectVersion(store as never, t, "censored")).toBe(
			false,
		);
		expect(fs.mkdir).not.toHaveBeenCalled();
		expect(toast.error).toHaveBeenCalled();
	});

	it("goes back to the open project when saving the copy fails", async () => {
		const store = makeStore(MAIN, main);
		save.saveProject.mockResolvedValue(false);
		expect(await createProjectVersion(store as never, t, "Clean")).toBe(false);
		expect(store.get(atoms.activeProjectDirAtom)).toBe(MAIN);
		expect(store.get(atoms.activeProjectManifestAtom)).toBe(main);
	});

	describe("one entry per song", () => {
		it("waits until every folder's versions are read before grouping", () => {
			const read = new Map([[MAIN, []]]);
			expect(versionsOfAll([MAIN, `${MAIN}/Censored`], read)).toBeNull();
			read.set(`${MAIN}/Censored`, []);
			expect(versionsOfAll([MAIN, `${MAIN}/Censored`], read)).toEqual({
				[MAIN]: [],
				[`${MAIN}/Censored`]: [],
			});
			expect(versionsOfAll([], new Map())).toEqual({});
		});

		it("finds the versions of any folder, main or alternate", async () => {
			expect(await listVersionsOfDir(`${MAIN}/Censored`)).toHaveLength(3);
			expect(await listVersionsOfDir("D:/TTML/Nothing here")).toEqual([]);
		});

		it("folds versions into their main project and keeps the list order", () => {
			const versions = [
				{ dir: MAIN, name: "Artist - Song" },
				{ dir: `${MAIN}/Censored`, name: "c", variant: "Censored" },
			];
			const entries = [
				{ dir: "D:\\TTML\\Artist - Song\\Censored" },
				{ dir: "D:/TTML/Other" },
				{ dir: "D:\\TTML\\Artist - Song" },
			];
			const groups = groupByMainProject(entries, {
				[entries[0].dir]: versions,
				[entries[2].dir]: versions,
			});
			expect(groups.map((g) => g.entry.dir)).toEqual([
				entries[2].dir,
				"D:/TTML/Other",
			]);
			expect(groups[0].members).toEqual([entries[0], entries[2]]);
			expect(groups[0].versions).toBe(versions);
			expect(groups[1].versions).toEqual([]);
		});

		it("shows a version alone when its main project is not listed", () => {
			const versions = [
				{ dir: MAIN, name: "Artist - Song" },
				{ dir: `${MAIN}/Censored`, name: "c", variant: "Censored" },
			];
			const entries = [{ dir: `${MAIN}/Censored` }];
			const groups = groupByMainProject(entries, {
				[entries[0].dir]: versions,
			});
			expect(groups).toHaveLength(1);
			expect(groups[0].entry).toBe(entries[0]);
		});
	});

	describe("change audio", () => {
		it("names a version's new audio like its TTML", async () => {
			const store = makeStore(`${MAIN}/Censored`, censored);
			expect(await replaceProjectAudio(store as never, t)).toBe(true);
			expect((store.get(atoms.projectAudioFileAtom) as File).name).toBe(
				"Artist - Song (Censored).flac",
			);
		});

		it("moves the old audio to old/ before saving the new one when keep old is on", async () => {
			const store = makeStore(`${MAIN}/Censored`, censored);
			store.values.set(atoms.projectKeepOldFilesAtom, true);
			expect(await replaceProjectAudio(store as never, t)).toBe(true);
			expect(save.moveToOldFolder).toHaveBeenCalledWith(
				`${MAIN}/Censored`,
				"song.flac",
			);
			expect(save.saveProject).toHaveBeenCalled();
			expect(picked.loadMusic).toHaveBeenCalledWith(
				store.get(atoms.projectAudioFileAtom),
			);
		});

		it("lets the save replace the old audio when keep old is off", async () => {
			const store = makeStore(MAIN, main);
			store.values.set(atoms.projectKeepOldFilesAtom, false);
			expect(await replaceProjectAudio(store as never, t)).toBe(true);
			// The main version keeps the picked file's name.
			expect(store.get(atoms.projectAudioFileAtom)).toBe(picked.audio);
			expect(save.moveToOldFolder).not.toHaveBeenCalled();
			expect(save.saveProject).toHaveBeenCalled();
		});

		it("changes nothing when the picker is cancelled", async () => {
			picked.open.mockResolvedValueOnce(null);
			const store = makeStore(MAIN, main);
			expect(await replaceProjectAudio(store as never, t)).toBe(false);
			expect(save.saveProject).not.toHaveBeenCalled();
			expect(store.get(atoms.projectAudioFileAtom)).toBeUndefined();
		});
	});
});
