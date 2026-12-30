// @vitest-environment jsdom
import { createStore } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	lyricLinesAtom,
	projectIdAtom,
	savedLyricLinesAtom,
	saveFileNameAtom,
} from "$/states/main";
import { newLyricLine, type TTMLLyric } from "$/types/ttml";
import { autoSaveProject } from "./autosave";
import { saveSessionBeforeUpdate } from "./save-before-update";

vi.mock("./autosave", () => ({ autoSaveProject: vi.fn(async () => {}) }));

const lyric = (): TTMLLyric => ({
	metadata: [],
	lyricLines: [newLyricLine()],
});

describe("saveSessionBeforeUpdate", () => {
	beforeEach(() => {
		vi.mocked(autoSaveProject).mockReset().mockResolvedValue(undefined);
		document.body.replaceChildren();
	});

	it("stores unsaved lyrics and marks them to come back", async () => {
		const store = createStore();
		const edited = lyric();
		store.set(savedLyricLinesAtom, lyric());
		store.set(lyricLinesAtom, edited);
		store.set(saveFileNameAtom, "song.ttml");
		await saveSessionBeforeUpdate(store);
		expect(autoSaveProject).toHaveBeenCalledWith(
			store.get(projectIdAtom),
			edited,
			expect.any(Number),
			expect.any(Number),
			expect.objectContaining({
				fileName: "song.ttml",
				restoreAfterUpdate: true,
			}),
		);
	});

	it("leaves lyrics that are already in a file alone", async () => {
		const store = createStore();
		const saved = lyric();
		store.set(lyricLinesAtom, saved);
		store.set(savedLyricLinesAtom, store.get(lyricLinesAtom));
		await saveSessionBeforeUpdate(store);
		expect(autoSaveProject).not.toHaveBeenCalled();
	});

	it("includes text still being typed in a field", async () => {
		const store = createStore();
		store.set(lyricLinesAtom, lyric());
		store.set(savedLyricLinesAtom, store.get(lyricLinesAtom));
		const typed = lyric();
		const input = document.body.appendChild(document.createElement("input"));
		input.addEventListener("blur", () => store.set(lyricLinesAtom, typed));
		input.focus();
		await saveSessionBeforeUpdate(store);
		expect(vi.mocked(autoSaveProject).mock.calls[0]?.[1]).toBe(typed);
	});

	it("rejects when the work can't be stored", async () => {
		vi.mocked(autoSaveProject).mockRejectedValue(new Error("disk full"));
		const store = createStore();
		store.set(savedLyricLinesAtom, lyric());
		store.set(lyricLinesAtom, lyric());
		await expect(saveSessionBeforeUpdate(store)).rejects.toThrow("disk full");
	});
});
