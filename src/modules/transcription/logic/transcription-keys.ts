/*
 * The shortcuts that work while typing. The global listener stays quiet inside
 * a text box, so the box matches them itself.
 */
import {
	getShortcutKey,
	type KeyBindingsConfig,
	shortcutKeyFromEvent,
} from "$/utils/keybindings";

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
 * The id of the action whose shortcut a key press in the text box matches.
 * `bindings` holds each action's shortcuts, the extra ones included.
 */
export function typingShortcut<Id extends string>(
	event: KeyLike,
	bindings: ReadonlyMap<Id, readonly KeyBindingsConfig[]>,
): Id | null {
	// AltGr types letters and brackets on many layouts.
	if (event.isComposing || event.getModifierState("AltGraph")) return null;
	// A key that types a character stays typing, even if someone binds it.
	const chord = event.ctrlKey || event.metaKey || event.altKey;
	if (!chord && event.key.length === 1) return null;
	const modifiers = [
		event.ctrlKey && "Control",
		event.metaKey && "Meta",
		event.altKey && "Alt",
		event.shiftKey && "Shift",
	].filter((key): key is string => !!key);
	const pressed = getShortcutKey([...modifiers, shortcutKeyFromEvent(event)]);
	for (const [id, list] of bindings) {
		if (
			list.some((keys) => keys.length > 0 && getShortcutKey(keys) === pressed)
		)
			return id;
	}
	return null;
}
