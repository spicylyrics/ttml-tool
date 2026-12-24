import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { cmdTranscribeRomanize } from "$/modules/keyboard/commands";
import {
	hasOriginalTextAtom,
	hasTranscriptTextAtom,
	TRANSCRIBE_ENABLED_ATOMS,
	transcriptViewAtom,
} from "./command-state";

// The keybinding registry listens on the window as soon as it's imported.
vi.hoisted(() => vi.stubGlobal("window", new EventTarget()));

describe("Romanize in the palette", () => {
	const enabled = TRANSCRIBE_ENABLED_ATOMS.get(cmdTranscribeRomanize.id);
	if (!enabled) throw new Error("Romanize has no enabled state");

	it("needs the original, not a started romanization", () => {
		const store = createStore();
		store.set(transcriptViewAtom, "romanization");
		expect(store.get(enabled)).toBe(false);
		store.set(hasOriginalTextAtom, true);
		store.set(hasTranscriptTextAtom, false);
		expect(store.get(enabled)).toBe(true);
	});
});
