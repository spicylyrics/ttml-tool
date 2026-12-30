import { createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";

const tauriState = vi.hoisted(() => ({ desktop: false }));

vi.mock("@tauri-apps/api/core", () => ({
	isTauri: () => tauriState.desktop,
}));

function stubWindowStorage(initial: Record<string, unknown> = {}) {
	const values = new Map(
		Object.entries(initial).map(([key, value]) => [key, JSON.stringify(value)]),
	);
	vi.stubGlobal("window", {
		localStorage: {
			getItem: (key: string) => values.get(key) ?? null,
			setItem: (key: string, value: string) => values.set(key, value),
			removeItem: (key: string) => values.delete(key),
		},
	});
	return values;
}

describe("allowConsecutiveBackgroundLinesAtom", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		vi.resetModules();
	});

	it("loads the persisted export setting before any component subscribes", async () => {
		stubWindowStorage({ allowConsecutiveBackgroundLines: true });

		const { allowConsecutiveBackgroundLinesAtom } = await import("./index");
		const store = createStore();

		expect(store.get(allowConsecutiveBackgroundLinesAtom)).toBe(true);
	});
});

describe("folderProjectsEnabledAtom", () => {
	afterEach(() => {
		tauriState.desktop = false;
		vi.unstubAllGlobals();
		vi.resetModules();
	});

	it("stays false and refuses writes outside desktop builds", async () => {
		tauriState.desktop = false;
		const values = stubWindowStorage({ folderProjectsEnabled: true });

		const { folderProjectsEnabledAtom } = await import("./index");
		const store = createStore();

		expect(store.get(folderProjectsEnabledAtom)).toBe(false);
		store.set(folderProjectsEnabledAtom, true);
		expect(store.get(folderProjectsEnabledAtom)).toBe(false);
		expect(values.get("folderProjectsEnabled")).toBe("false");
	});

	it("supports reading and updater writes in desktop builds", async () => {
		tauriState.desktop = true;
		const values = stubWindowStorage({ folderProjectsEnabled: false });

		const { folderProjectsEnabledAtom } = await import("./index");
		const store = createStore();

		expect(store.get(folderProjectsEnabledAtom)).toBe(false);
		store.set(folderProjectsEnabledAtom, (prev) => !prev);
		expect(store.get(folderProjectsEnabledAtom)).toBe(true);
		expect(values.get("folderProjectsEnabled")).toBe("true");
	});
});
