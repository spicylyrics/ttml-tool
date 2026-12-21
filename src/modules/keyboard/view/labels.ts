import {
	followsLetter,
	formatKeyBindingsAsArray,
	shortcutKeyFromEvent,
} from "$/utils/keybindings";
import type { KeyBindingsConfig } from "../types";
import { type KeyBindingRef, splitBinding } from "./key-index";
import { isModifierCode, layoutLabel } from "./layouts";
import type { KeyboardLayoutInfo } from "./use-keyboard-layout";

// Keys that only appear on caps, never in a saved shortcut's usual wording.
const CAP_ONLY_LABELS: Record<string, string> = {
	CapsLock: "Caps",
	ContextMenu: "Menu",
};

/** What a key cap prints, following the user's layout where it is known. */
export function capLabel(code: string, layout: KeyboardLayoutInfo): string {
	if (isModifierCode(code)) return formatKeyBindingsAsArray([code])[0];
	const reported = layout.labels?.get(code);
	if (reported && reported.trim().length === 1) return reported.toUpperCase();
	return (
		layoutLabel(layout.layout, code) ??
		CAP_ONLY_LABELS[code] ??
		formatKeyBindingsAsArray([code])[0]
	);
}

// Narrow caps print a short form; the full name stays in labels and combos.
const CAP_FACE_LABELS: Record<string, string> = {
	Backspace: "Bksp",
	Insert: "Ins",
	Delete: "Del",
	PageUp: "PgUp",
	PageDown: "PgDn",
};

/** The text on the cap itself, shortened where the full name doesn't fit. */
export function capFaceLabel(code: string, layout: KeyboardLayoutInfo): string {
	return CAP_FACE_LABELS[code] ?? capLabel(code, layout);
}

/** The binding key a cap presses with `modifiers` held, matching `shortcutKeyFromEvent`. */
export function capShortcutKey(
	code: string,
	layout: KeyboardLayoutInfo,
	modifiers: readonly string[] = [],
): string {
	const key = layout.labels?.get(code) ?? layoutLabel(layout.layout, code);
	if (!key) return code;
	return shortcutKeyFromEvent({
		code,
		key,
		ctrlKey: modifiers.includes("Control"),
		metaKey: modifiers.includes("Meta"),
		altKey: modifiers.includes("Alt"),
	});
}

/** Every binding a cap runs, on any layer. */
export function capRefs(
	index: ReadonlyMap<string, KeyBindingRef[]>,
	code: string,
	layout: KeyboardLayoutInfo,
): KeyBindingRef[] {
	const keys = new Set([
		capShortcutKey(code, layout),
		capShortcutKey(code, layout, ["Control"]),
	]);
	return [...keys].flatMap((key) =>
		(index.get(key) ?? []).filter(
			(ref) => capShortcutKey(code, layout, ref.modifiers) === key,
		),
	);
}

/**
 * A shortcut the way the keyboard view prints it: modifiers from the shared
 * formatter, letters as themselves where they follow the layout (Ctrl+Z), other
 * keys as their caps print them (they keep their position), so it matches the
 * board.
 */
export function formatViewCombo(
	binding: KeyBindingsConfig,
	layout: KeyboardLayoutInfo,
): string {
	const { modifiers, keys } = splitBinding(binding);
	const parts = [
		...formatKeyBindingsAsArray(modifiers),
		...keys.map((code) =>
			followsLetter(modifiers) && /^Key[A-Z]$/.test(code)
				? code.slice(3)
				: capLabel(code, layout),
		),
	];
	return parts.join(navigator.userAgent.includes("Mac") ? "" : "+");
}
