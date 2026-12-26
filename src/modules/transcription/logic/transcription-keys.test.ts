import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { paletteListsCommand } from "$/modules/command-palette/palette-commands";
import { allKeyBindingListsAtom } from "$/modules/keyboard/binding-list";
import * as commands from "$/modules/keyboard/commands";
import { findKeyBindingListConflicts } from "$/modules/keyboard/conflicts";
import { isCommandListed } from "$/modules/keyboard/registry";
import { typingShortcut } from "./transcription-keys";

// The keybinding registry listens on the window as soon as it's imported.
vi.hoisted(() => vi.stubGlobal("window", new EventTarget()));

const TYPING = [
	commands.cmdTranscribePlayPause,
	commands.cmdTranscribeSeekBackward,
	commands.cmdTranscribeSeekForward,
	commands.cmdTranscribeVolumeUp,
	commands.cmdTranscribeBold,
	commands.cmdTranscribeItalic,
	...commands.cmdTranscribeSingers,
	...commands.cmdTranscribeAlsoSingers,
	commands.cmdTranscribePasteSection,
	commands.cmdTranscribeVolumeDown,
	commands.cmdTranscribeSlower,
	commands.cmdTranscribeFaster,
	commands.cmdTranscribeResetSpeed,
];
const bindings = new Map(
	TYPING.map((command) => [command.id, [command.defaultKeys]]),
);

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

describe("typingShortcut", () => {
	it("matches the default keys", () => {
		const alt = { altKey: true };
		// Esc pauses without a chord; an open find panel takes it first.
		expect(typingShortcut(press("Escape"), bindings)).toBe(
			"transcribePlayPause",
		);
		// An IME uses Esc to cancel what it is composing.
		expect(
			typingShortcut(press("Escape", { isComposing: true }), bindings),
		).toBeNull();
		// Alt+P is free now: it types a letter on some layouts.
		expect(
			typingShortcut(press("KeyP", { key: "π", ...alt }), bindings),
		).toBeNull();
		expect(typingShortcut(press("ArrowLeft", alt), bindings)).toBe(
			"transcribeSeekBackward",
		);
		expect(typingShortcut(press("ArrowUp", alt), bindings)).toBe(
			"transcribeVolumeUp",
		);
		// The key's place decides, whatever the layout types there.
		expect(
			typingShortcut(press("BracketRight", { key: "+", ...alt }), bindings),
		).toBe("transcribeFaster");
		expect(
			typingShortcut(press("KeyP", { shiftKey: true, ...alt }), bindings),
		).toBeNull();
	});

	it("tells a singer from adding them to the lines", () => {
		const alt = { altKey: true };
		expect(
			typingShortcut(press("Digit2", { key: "2", ...alt }), bindings),
		).toBe("transcribeSinger2");
		expect(
			typingShortcut(
				press("Digit2", { key: "@", shiftKey: true, ...alt }),
				bindings,
			),
		).toBe("transcribeAlsoSinger2");
	});

	it("matches a rebound key and an extra one", () => {
		const custom = new Map([["play", [["Control", "KeyP"], ["F8"]]]]);
		expect(
			typingShortcut(press("KeyP", { key: "p", ctrlKey: true }), custom),
		).toBe("play");
		expect(typingShortcut(press("F8"), custom)).toBe("play");
		expect(typingShortcut(press("Escape"), custom)).toBeNull();
	});

	it("leaves typing alone, even for a bound letter", () => {
		const custom = new Map([
			["play", [["KeyP"], ["Shift", "KeyP"], ["Space"]]],
		]);
		expect(typingShortcut(press("KeyP", { key: "p" }), custom)).toBeNull();
		expect(
			typingShortcut(press("KeyP", { key: "P", shiftKey: true }), custom),
		).toBeNull();
		expect(typingShortcut(press("Space", { key: " " }), custom)).toBeNull();
		expect(typingShortcut(press("ArrowLeft"), bindings)).toBeNull();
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
			typingShortcut(
				press("KeyP", { altKey: true, isComposing: true }),
				bindings,
			),
		).toBeNull();
	});
});

describe("Transcribe actions", () => {
	const listed = (mode: string) =>
		TYPING.filter((command) => paletteListsCommand(command, mode));

	it("are in the palette only on the Transcribe tab", () => {
		expect(listed("transcribe")).toHaveLength(TYPING.length);
		for (const mode of ["edit", "sync", "preview"])
			expect(listed(mode)).toHaveLength(0);
	});

	it("are all in the shortcut lists", () => {
		const store = createStore();
		const inLists = store
			.get(allKeyBindingListsAtom)
			.filter(({ command }) => command.category === "Transcribe").length;

		expect(isCommandListed(store.get, commands.cmdSwitchTranscribeMode)).toBe(
			true,
		);
		expect(inLists).toBe(23);
	});

	it("don't clash with any other default", () => {
		const store = createStore();
		const conflicts = findKeyBindingListConflicts(
			store.get(allKeyBindingListsAtom),
		);
		const ids = [...conflicts.keys()].filter((id) => /transcri/i.test(id));
		expect(ids).toEqual([]);
	});
});
