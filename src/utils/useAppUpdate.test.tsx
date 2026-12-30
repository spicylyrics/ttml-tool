// @vitest-environment jsdom
import { relaunch } from "@tauri-apps/plugin-process";
import type { Update } from "@tauri-apps/plugin-updater";
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRestoreAfterUpdate } from "$/modules/project/autosave/autosave";
import { saveSessionBeforeUpdate } from "$/modules/project/autosave/save-before-update";
import {
	updateErrorAtom,
	updateInfoAtom,
	updateStatusAtom,
} from "$/states/update";
import { useAppUpdate } from "./useAppUpdate";

vi.mock("@tauri-apps/api/core", () => ({
	invoke: vi.fn(),
	isTauri: () => true,
}));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch: vi.fn() }));
vi.mock("@tauri-apps/plugin-updater", () => ({ Update: class {} }));
vi.mock("$/modules/project/autosave/autosave", () => ({
	clearRestoreAfterUpdate: vi.fn(),
}));
vi.mock("$/modules/project/autosave/save-before-update", () => ({
	saveSessionBeforeUpdate: vi.fn(),
}));

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const steps: string[] = [];
const step = (name: string) => async () => {
	steps.push(name);
};

async function install() {
	const store = createStore();
	store.set(updateInfoAtom, {
		version: "1.0.0",
		download: step("download"),
		install: step("install"),
	} as unknown as Update);
	let run = async () => {};
	const Probe = () => {
		run = useAppUpdate().installUpdate;
		return null;
	};
	const root = createRoot(document.createElement("div"));
	act(() =>
		root.render(
			<Provider store={store}>
				<Probe />
			</Provider>,
		),
	);
	await act(() => run());
	act(() => root.unmount());
	return store;
}

describe("installing an update", () => {
	beforeEach(() => {
		steps.length = 0;
		vi.mocked(saveSessionBeforeUpdate)
			.mockReset()
			.mockImplementation(step("save"));
		vi.mocked(relaunch).mockReset().mockImplementation(step("relaunch"));
		vi.mocked(clearRestoreAfterUpdate).mockReset().mockResolvedValue();
		vi.spyOn(console, "error").mockImplementation(() => {});
	});

	it("saves after the download, before installing, and again before restarting", async () => {
		await install();
		expect(steps).toEqual(["download", "save", "install", "save", "relaunch"]);
	});

	it("doesn't install when the work can't be saved", async () => {
		vi.mocked(saveSessionBeforeUpdate).mockRejectedValue(
			new Error("disk full"),
		);
		const store = await install();
		expect(steps).toEqual(["download"]);
		expect(store.get(updateStatusAtom)).toBe("install-failed");
		expect(store.get(updateErrorAtom)).toContain("disk full");
		expect(clearRestoreAfterUpdate).toHaveBeenCalled();
	});
});
