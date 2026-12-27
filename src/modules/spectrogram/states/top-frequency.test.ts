// @vitest-environment jsdom
import { type Atom, createStore } from "jotai";
import { afterEach, describe, expect, it, vi } from "vitest";

const KEY = "settings_spectrogramTopFrequency";

async function loadStates() {
	// Vite's Jotai refresh plugin caches atoms across vi.resetModules().
	vi.stubGlobal("jotaiAtomCache", undefined);
	vi.resetModules();
	const states = await import("./index");
	const audio = await import("$/modules/audio/states/index.ts");
	return { ...states, audioBufferAtom: audio.audioBufferAtom };
}

afterEach(() => {
	localStorage.clear();
	vi.unstubAllGlobals();
});

describe("spectrogram defaults", () => {
	/** The settings as the app sees them once something is showing them. */
	async function settings() {
		const states = await loadStates();
		const store = createStore();
		const read = <T>(atom: Atom<T>) => {
			store.sub(atom, () => {});
			return store.get(atom);
		};
		return [
			read(states.spectrogramFrequencyScaleAtom),
			read(states.spectrogramTopFrequencyAtom),
			read(states.spectrogramFftSizeAtom),
		];
	}

	it("show voices up close when nothing was ever changed", async () => {
		expect(await settings()).toEqual(["mel", "voice", 2048]);
		// Not saved, so a later default can still reach these users.
		expect(localStorage.length).toBe(0);
	});

	it("leave settings someone picked alone, even the old defaults", async () => {
		localStorage.setItem("settings_spectrogramFrequencyScale", '"linear"');
		localStorage.setItem(KEY, '"full"');
		localStorage.setItem("settings_spectrogramFftSize", "1024");
		expect(await settings()).toEqual(["linear", "full", 1024]);
	});

	it("replace saved values the app doesn't know", async () => {
		localStorage.setItem("settings_spectrogramFrequencyScale", '"bark"');
		localStorage.setItem(KEY, '"treble"');
		expect(await settings()).toEqual(["mel", "voice", 2048]);
	});
});

describe("spectrogramTopFrequencyAtom", () => {
	it("moves the ruler and hover top to about 8 kHz on voice", async () => {
		const {
			audioBufferAtom,
			spectrogramFftSizeAtom,
			spectrogramHeightAtom,
			spectrogramHoverFrequencyAtom,
			spectrogramHoverPyAtom,
			spectrogramTopFrequencyAtom,
			spectrogramTopHzAtom,
		} = await loadStates();
		const store = createStore();
		store.set(audioBufferAtom, { sampleRate: 48000 } as AudioBuffer);
		store.set(spectrogramFftSizeAtom, 1024);
		store.set(spectrogramHeightAtom, 256);
		store.set(spectrogramHoverPyAtom, 0);

		store.set(spectrogramTopFrequencyAtom, "full");
		expect(store.get(spectrogramTopHzAtom)).toBeCloseTo(427 * 46.875, 6);
		store.set(spectrogramTopFrequencyAtom, "voice");
		expect(store.get(spectrogramTopHzAtom)).toBeCloseTo(171 * 46.875, 6);
		expect(store.get(spectrogramHoverFrequencyAtom)).toBeCloseTo(
			171 * 46.875,
			6,
		);
		expect(localStorage.getItem(KEY)).toBe(JSON.stringify("voice"));
	});
});
