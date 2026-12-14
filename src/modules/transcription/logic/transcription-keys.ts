/*
 * The playback shortcuts while typing. Plain keys type, so each one is the
 * user's own playback binding with Alt added.
 */
import {
	getShortcutKey,
	type KeyBindingsConfig,
	shortcutKeyFromEvent,
} from "$/utils/keybindings";

export type PlaybackAction =
	| "playPause"
	| "seekBackward"
	| "seekForward"
	| "volumeUp"
	| "volumeDown"
	| "slower"
	| "faster"
	| "resetSpeed";

/** A binding that already holds one of these, or is a function key, types nothing. */
const CHORD_KEYS = /^(Control|Meta|Alt|F\d{1,2})$/;

/** The chord to press in the text box for a binding. */
export function typingBinding(binding: KeyBindingsConfig): KeyBindingsConfig {
	if (binding.length === 0 || binding.some((key) => CHORD_KEYS.test(key)))
		return binding;
	return ["Alt", ...binding];
}

type KeyLike = Pick<
	KeyboardEvent,
	| "code"
	| "key"
	| "altKey"
	| "ctrlKey"
	| "metaKey"
	| "shiftKey"
	| "isComposing"
	| "getModifierState"
>;

/**
 * The playback action a key press in the text box asks for. Esc also plays and
 * pauses: most desktops keep Alt+Space for the window menu.
 */
export function typingShortcut(
	event: KeyLike,
	bindings: Record<PlaybackAction, KeyBindingsConfig>,
): PlaybackAction | null {
	// AltGr types letters and brackets on many layouts.
	if (event.isComposing || event.getModifierState("AltGraph")) return null;
	const modifiers = [
		event.ctrlKey && "Control",
		event.metaKey && "Meta",
		event.altKey && "Alt",
		event.shiftKey && "Shift",
	].filter((key): key is string => !!key);
	if (modifiers.length === 0 && event.code === "Escape") return "playPause";
	const pressed = getShortcutKey([...modifiers, shortcutKeyFromEvent(event)]);
	for (const [action, binding] of Object.entries(bindings)) {
		const chord = typingBinding(binding);
		if (chord.length > 0 && getShortcutKey(chord) === pressed)
			return action as PlaybackAction;
	}
	return null;
}
