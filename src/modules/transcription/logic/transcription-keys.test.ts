import { describe, expect, it, vi } from "vitest";
import {
	type PlaybackAction,
	typingBinding,
	typingShortcut,
} from "./transcription-keys";

// The keybinding registry listens on the window as soon as it's imported.
vi.hoisted(() => vi.stubGlobal("window", new EventTarget()));

const bindings: Record<PlaybackAction, string[]> = {
	playPause: ["Space"],
	seekBackward: ["ArrowLeft"],
	seekForward: ["ArrowRight"],
	volumeUp: ["ArrowUp"],
	volumeDown: ["ArrowDown"],
	slower: ["BracketLeft"],
	faster: ["BracketRight"],
	resetSpeed: ["Quote"],
};

const press = (
	code: string,
	{
		key = code,
		altGraph = false,
		...mods
	}: Partial<
		Record<
			"altKey" | "ctrlKey" | "metaKey" | "shiftKey" | "isComposing",
			boolean
		>
	> & { key?: string; altGraph?: boolean } = {},
) => ({
	code,
	key,
	altKey: false,
	ctrlKey: false,
	metaKey: false,
	shiftKey: false,
	isComposing: false,
	getModifierState: (name: string) => altGraph && name === "AltGraph",
	...mods,
});

describe("typingBinding", () => {
	it("adds Alt to keys that would type", () => {
		expect(typingBinding(["Space"])).toEqual(["Alt", "Space"]);
		expect(typingBinding(["Shift", "KeyK"])).toEqual(["Alt", "Shift", "KeyK"]);
	});

	it("keeps chords, function keys and unbound as they are", () => {
		expect(typingBinding(["Control", "KeyK"])).toEqual(["Control", "KeyK"]);
		expect(typingBinding(["Alt", "KeyK"])).toEqual(["Alt", "KeyK"]);
		expect(typingBinding(["F8"])).toEqual(["F8"]);
		expect(typingBinding([])).toEqual([]);
	});
});

describe("typingShortcut", () => {
	it("maps Alt and the playback keys", () => {
		const alt = { altKey: true };
		expect(typingShortcut(press("Space", alt), bindings)).toBe("playPause");
		expect(typingShortcut(press("ArrowLeft", alt), bindings)).toBe(
			"seekBackward",
		);
		expect(typingShortcut(press("ArrowUp", alt), bindings)).toBe("volumeUp");
		expect(typingShortcut(press("Quote", alt), bindings)).toBe("resetSpeed");
		// The key's place decides, whatever the layout types there.
		expect(
			typingShortcut(press("BracketRight", { key: "+", ...alt }), bindings),
		).toBe("faster");
	});

	it("follows the user's own bindings", () => {
		const custom = { ...bindings, playPause: ["Control", "KeyP"] };
		expect(
			typingShortcut(press("KeyP", { key: "p", ctrlKey: true }), custom),
		).toBe("playPause");
		expect(typingShortcut(press("Space", { altKey: true }), custom)).toBeNull();
	});

	it("plays and pauses on Esc", () => {
		expect(typingShortcut(press("Escape"), bindings)).toBe("playPause");
		expect(
			typingShortcut(press("Escape", { shiftKey: true }), bindings),
		).toBeNull();
	});

	it("leaves typing alone", () => {
		expect(typingShortcut(press("Space"), bindings)).toBeNull();
		expect(typingShortcut(press("ArrowLeft"), bindings)).toBeNull();
		expect(typingShortcut(press("BracketLeft"), bindings)).toBeNull();
	});

	it("leaves AltGr and input methods alone", () => {
		// Windows reports AltGr as Ctrl+Alt.
		expect(
			typingShortcut(
				press("BracketLeft", { altKey: true, ctrlKey: true }),
				bindings,
			),
		).toBeNull();
		expect(
			typingShortcut(
				press("BracketLeft", { altKey: true, altGraph: true }),
				bindings,
			),
		).toBeNull();
		expect(
			typingShortcut(press("Escape", { isComposing: true }), bindings),
		).toBeNull();
	});
});
