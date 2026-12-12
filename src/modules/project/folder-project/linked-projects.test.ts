import { beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({
	remove: vi.fn(async () => undefined),
	readDir: vi.fn(async () => []),
	readTextFile: vi.fn(async () => ""),
}));
const old = vi.hoisted(() => ({
	moveToOldFolder: vi.fn(async () => "moved"),
}));
const recent = vi.hoisted(() => ({ removeRecentProject: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true }));
vi.mock("@tauri-apps/api/path", () => ({
	appDataDir: async () => "C:/AppData/tool",
	join: async (...parts: string[]) => parts.join("/"),
}));
vi.mock("@tauri-apps/plugin-fs", () => fs);
vi.mock("$/utils/logging", () => ({ error: vi.fn() }));
vi.mock("./old-files", () => old);
vi.mock("./recent-projects", () => recent);

import { removeLinkedProject } from "./linked-projects";

const ROOT = "C:/AppData/tool/projects";

beforeEach(() => vi.clearAllMocks());

describe("removeLinkedProject", () => {
	it("deletes the app's project folder by default", async () => {
		await removeLinkedProject(`${ROOT}/abc`);
		expect(fs.remove).toHaveBeenCalledWith(`${ROOT}/abc`, { recursive: true });
		expect(old.moveToOldFolder).not.toHaveBeenCalled();
		expect(recent.removeRecentProject).toHaveBeenCalledWith(`${ROOT}/abc`);
	});

	it("moves the folder, backup included, into old/ when asked to keep it", async () => {
		await removeLinkedProject(`${ROOT}/abc`, { keepFiles: true });
		expect(old.moveToOldFolder).toHaveBeenCalledWith(ROOT, "abc");
		expect(fs.remove).not.toHaveBeenCalled();
		expect(recent.removeRecentProject).toHaveBeenCalledWith(`${ROOT}/abc`);
	});

	it("refuses folders the app did not create", async () => {
		await expect(
			removeLinkedProject("D:/Music/abc", { keepFiles: true }),
		).rejects.toThrow();
		expect(old.moveToOldFolder).not.toHaveBeenCalled();
		expect(fs.remove).not.toHaveBeenCalled();
	});
});
