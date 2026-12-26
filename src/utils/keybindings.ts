import { type Atom, atom, type createStore, useAtomValue } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { type DependencyList, useEffect } from "react";
import { warn } from "./logging.ts";
import { isPopover } from "./release-pointer-focus.ts";

export type KeyBindingsConfig = string[];
export interface KeyBindingEvent {
	downTime: number;
	downTimeOffset: number;
	triggerTime: number;
	/** True for the OS key repeats of a held key (only sent to repeating bindings). */
	repeat?: boolean;
}
export type KeyBindingCallback = (evt: KeyBindingEvent) => void;

/**
 * 触发模式枚举
 */
export enum KeyBindingTriggerMode {
	KeyDown = "keydown",
	KeyUp = "keyup",
}

/**
 * 用于在事件监听器中快速读取当前模式
 */
let currentTriggerMode: KeyBindingTriggerMode = KeyBindingTriggerMode.KeyDown;

// TODO: 把这个组件变成 hook 这样就可以直接读取 atom 而不是手动解析 localStorage 了
if (typeof localStorage !== "undefined") {
	const raw = localStorage.getItem("keyBindingTriggerMode");
	if (raw) {
		try {
			const parsed = JSON.parse(raw);
			currentTriggerMode = parsed as KeyBindingTriggerMode;
		} catch {
			currentTriggerMode = raw as KeyBindingTriggerMode;
		}
	}
}

if (
	currentTriggerMode !== KeyBindingTriggerMode.KeyDown &&
	currentTriggerMode !== KeyBindingTriggerMode.KeyUp
) {
	currentTriggerMode = KeyBindingTriggerMode.KeyDown;
}

const internalTriggerModeAtom = atomWithStorage<KeyBindingTriggerMode>(
	"keyBindingTriggerMode",
	currentTriggerMode,
	undefined,
	{ getOnInit: true },
);

export const keyBindingTriggerModeAtom = atom(
	(get) => get(internalTriggerModeAtom),
	(_get, set, newValue: KeyBindingTriggerMode) => {
		set(internalTriggerModeAtom, newValue);
		currentTriggerMode = newValue;
	},
);

// Display names for KeyboardEvent.code values that don't read as typed.
const KEY_LABELS: Record<string, string> = {
	ArrowLeft: "←",
	ArrowRight: "→",
	ArrowUp: "↑",
	ArrowDown: "↓",
	BracketLeft: "[",
	BracketRight: "]",
	Backquote: "`",
	Backslash: "\\",
	IntlBackslash: "\\",
	Comma: ",",
	Equal: "=",
	Minus: "-",
	Period: ".",
	Quote: "'",
	Semicolon: ";",
	Slash: "/",
	Escape: "Esc",
	PageUp: "Page Up",
	PageDown: "Page Down",
	NumpadAdd: "Num +",
	NumpadSubtract: "Num -",
	NumpadMultiply: "Num *",
	NumpadDivide: "Num /",
	NumpadDecimal: "Num .",
	NumpadEqual: "Num =",
	NumpadEnter: "Num Enter",
};

/**
 * What each key prints on the current layout, where the browser can tell
 * (Chromium and WebView2). Elsewhere letters keep their QWERTY names.
 */
let layoutLabels: ReadonlyMap<string, string> | undefined;

function loadLayoutLabels() {
	const { keyboard } = navigator as {
		keyboard?: { getLayoutMap?(): Promise<ReadonlyMap<string, string>> };
	};
	keyboard
		?.getLayoutMap?.()
		.then((map) => {
			layoutLabels = map;
		})
		// Blocked in some frames and permission policies; fall back quietly.
		.catch(() => {});
}

function formatKeyName(key: string, byLetter: boolean): string {
	const label = KEY_LABELS[key];
	if (label) return label;
	if (!byLetter && /^Key[A-Z]$/.test(key)) {
		const printed = layoutLabels?.get(key);
		if (printed && /^[!-~]$/.test(printed)) return printed.toUpperCase();
	}
	const match = /^(?:Key([A-Z])|Digit(\d)|Numpad(\d))$/.exec(key);
	if (match) return match[1] ?? match[2] ?? `Num ${match[3]}`;
	return key;
}

/** Display text such as "Ctrl+Shift+2", or "⌃⇧2" on macOS. Display only. */
export function formatKeyBindings(cfg: KeyBindingsConfig): string {
	return formatKeyBindingsAsArray(cfg).join(
		navigator.userAgent.includes("Mac") ? "" : "+",
	);
}

export function formatKeyBindingsAsArray(cfg: KeyBindingsConfig): string[] {
	const sorted = normalizeKeyBindings(cfg).sort((a, b) => {
		const indexA = MODIFIER_ORDER.indexOf(a);
		const indexB = MODIFIER_ORDER.indexOf(b);
		if (indexA !== -1 && indexB !== -1) return indexA - indexB;
		if (indexA !== -1) return -1;
		if (indexB !== -1) return 1;
		return a.localeCompare(b);
	});
	const byLetter = followsLetter(sorted);
	return sorted.map((key) => {
		if (navigator.userAgent.includes("Mac")) {
			if (key === "Control") return "⌃";
			if (key === "Alt") return "⌥";
			if (key === "Shift") return "⇧";
			if (key === "Meta") return "⌘";
		} else {
			if (key === "Control") return "Ctrl";
			if (key === "Meta" && navigator.userAgent.includes("Windows"))
				return "Win";
		}
		return formatKeyName(key, byLetter);
	});
}

export const RESET_KEYBINDING = Symbol("reset-keybinding");

export function atomWithKeybindingStorage(
	storageName: string,
	defaultValue: KeyBindingsConfig,
) {
	const key = `keybindings:${storageName}`;
	const keyAtom = atomWithStorage(key, defaultValue);
	return atom(
		(get) => get(keyAtom),
		async (_get, set, update?: KeyBindingsConfig | typeof RESET_KEYBINDING) => {
			if (update) {
				if (update === RESET_KEYBINDING) set(keyAtom, defaultValue);
				else set(keyAtom, update);
			} else {
				try {
					set(keyAtom, await recordShortcut());
				} catch {
					// Canceling recording leaves the current binding intact.
				}
			}
		},
	);
}

export function normalizeKeyCode(code: string): string {
	if (code === "KeyHome") return "Home";
	if (code === "KeyEnd") return "End";
	return code.replace(/^(Control|Meta|Alt|Shift)(Left|Right)$/, "$1");
}

/**
 * Whether a shortcut's letters follow what the layout types. Shortcuts with
 * Ctrl, Cmd or Alt are known by their letter; plain and Shift ones by where
 * the fingers rest.
 */
export function followsLetter(modifiers: readonly string[]): boolean {
	return ["Control", "Meta", "Alt"].some((key) => modifiers.includes(key));
}

/**
 * The binding key an event presses. Plain and Shift shortcuts keep their
 * physical position, so the sync keys F, G and H stay side by side on Colemak,
 * Dvorak or AZERTY. With Ctrl, Cmd or Alt, letters A-Z follow the character the
 * layout types, so Ctrl+Z is the key printed Z.
 * Every other key keeps its physical position: digits and punctuation move
 * between layouts, dead keys type nothing, and macOS Option or AltGr turn
 * letters into other characters (Option+C types ç), so matching their
 * characters would leave defaults unreachable. Non-Latin layouts stay
 * physical too, since their letters are not A-Z.
 */
export function shortcutKeyFromEvent(
	event: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "metaKey" | "altKey">,
): string {
	const byLetter = event.ctrlKey || event.metaKey || event.altKey;
	if (byLetter && /^[a-z]$/i.test(event.key))
		return `Key${event.key.toUpperCase()}`;
	return normalizeKeyCode(event.code);
}

export function normalizeKeyBindings(cfg: Iterable<string>): KeyBindingsConfig {
	return [...new Set([...cfg].map(normalizeKeyCode))];
}

const pressingKeys = new Set<string>();
const registeredKeyBindings = new Map<string, Set<KeyBindingCallback>>();
const registeredAtomBindings = new Map<
	ReturnType<typeof atomWithKeybindingStorage>,
	Set<KeyBindingCallback>
>();
/** Callbacks that keep running while their key is held. */
const repeatingCallbacks = new WeakSet<KeyBindingCallback>();
/** Callbacks that still run while a dialog is open (the latency test's taps). */
const dialogCallbacks = new WeakSet<KeyBindingCallback>();
/** Keys that went down behind a dialog, so their release can't reach the editor after it closes. */
const dialogDownCodes = new Set<string>();

const MODIFIER_ORDER = ["Control", "Meta", "Alt", "Shift"];
export function getShortcutKey(cfg: KeyBindingsConfig | Set<string>) {
	const keys = normalizeKeyBindings(cfg);
	keys.sort((a, b) => {
		const indexA = MODIFIER_ORDER.indexOf(a);
		const indexB = MODIFIER_ORDER.indexOf(b);
		if (indexA !== -1 && indexB !== -1) return indexA - indexB;
		if (indexA !== -1) return -1;
		if (indexB !== -1) return 1;
		return a.localeCompare(b);
	});
	return keys.join(" + ");
}

const keyDownTimes = new Map<string, number>();
const heldKeyCodes = new Map<string, string>();

function clearPressingKeys() {
	dialogDownCodes.clear();
	pressingKeys.clear();
	keyDownTimes.clear();
	heldKeyCodes.clear();
}

/**
 * Switching the keyboard layout (Win+Space, Alt+Shift) can swallow a modifier's
 * keyup, and a modifier stuck as held turns every plain shortcut into an unbound
 * chord. The flags on the event say what is really down. AltGr is skipped: it
 * turns the Ctrl and Alt flags off while it is held.
 */
function releaseStaleModifiers(evt: KeyboardEvent) {
	if (evt.getModifierState?.("AltGraph")) return;
	const held: Record<string, boolean> = {
		Control: evt.ctrlKey,
		Meta: evt.metaKey,
		Alt: evt.altKey,
		Shift: evt.shiftKey,
	};
	for (const [code, key] of heldKeyCodes) {
		if (held[key] !== false) continue;
		pressingKeys.delete(key);
		keyDownTimes.delete(key);
		heldKeyCodes.delete(code);
	}
}

/**
 * When the held shortcut was pressed. A modifier may be held long before the
 * key it goes with, or through several of them, so it only counts on its own.
 */
function shortcutDownTime(evt: KeyboardEvent) {
	const held = [...keyDownTimes];
	const keys = held.filter(([key]) => !MODIFIER_ORDER.includes(key));
	const times = (keys.length > 0 ? keys : held).map(([, time]) => time);
	return times.length > 0 ? Math.min(...times) : evt.timeStamp;
}

/**
 * Fast syncing rolls keys: G goes down before H comes up. The held H would turn
 * the press into an unbound "G + H" and drop it, so fall back to the pressed key
 * with only the held modifiers.
 */
function dispatchPressingKeys(
	code: string,
	evt: KeyboardEvent,
	repeat = false,
	dialogOnly = false,
) {
	const joined = getShortcutKey(pressingKeys);
	if (registeredKeyBindings.has(joined) || MODIFIER_ORDER.includes(code)) {
		triggerCallbacks(joined, evt, shortcutDownTime(evt), repeat, dialogOnly);
		return;
	}
	const modifiers = [...pressingKeys].filter((key) =>
		MODIFIER_ORDER.includes(key),
	);
	triggerCallbacks(
		getShortcutKey([...modifiers, code]),
		evt,
		keyDownTimes.get(code) ?? evt.timeStamp,
		repeat,
		dialogOnly,
	);
}

function triggerCallbacks(
	joinedKey: string,
	evt: KeyboardEvent,
	targetTime: number,
	repeat = false,
	dialogOnly = false,
) {
	const registered = registeredKeyBindings.get(joinedKey);
	const callbacks = [...(registered ?? [])].filter(
		(cb) =>
			(!repeat || repeatingCallbacks.has(cb)) &&
			(!dialogOnly || dialogCallbacks.has(cb)),
	);
	if (callbacks.length > 0) {
		const downTimeOffset = evt.timeStamp - targetTime;
		const e: KeyBindingEvent = {
			downTime: targetTime,
			downTimeOffset,
			triggerTime: evt.timeStamp,
			...(repeat ? { repeat: true } : {}),
		};
		for (const cb of callbacks) {
			try {
				cb(e);
			} catch (err) {
				warn("Error in key binding ", joinedKey, "callback", err);
			}
		}
		evt.preventDefault();
		evt.stopPropagation();
		evt.stopImmediatePropagation();
	}
}

window.addEventListener("keydown", (evt) => {
	// IME keystrokes belong to the composition, not to shortcuts.
	if (evt.isComposing || evt.key === "Process") return;
	if (evt.repeat) {
		// A held key re-runs only the bindings that asked for it.
		const code = heldKeyCodes.get(evt.code);
		if (code && !isEditingElement(evt))
			dispatchPressingKeys(code, evt, true, isBehindOpenDialog(evt));
		return;
	}
	if (isEditingElement(evt)) {
		clearPressingKeys();
		return;
	}
	// Behind a dialog only bindings that opted in run; the editor stays quiet.
	const inDialog = isBehindOpenDialog(evt);
	if (inDialog) dialogDownCodes.add(evt.code);
	else dialogDownCodes.delete(evt.code);
	releaseStaleModifiers(evt);

	const code = shortcutKeyFromEvent(evt);
	heldKeyCodes.set(evt.code, code);
	keyDownTimes.set(code, evt.timeStamp);

	// 阻止空格滚动
	if (
		(evt.code === "Space" || evt.code === "Home" || evt.code === "End") &&
		evt.target === document.body
	) {
		evt.preventDefault();
		evt.stopPropagation();
	}

	pressingKeys.add(code);

	if (currentTriggerMode === KeyBindingTriggerMode.KeyDown) {
		dispatchPressingKeys(code, evt, false, inDialog);
	}
});

window.addEventListener("keyup", (evt) => {
	if (isEditingElement(evt)) {
		clearPressingKeys();
		return;
	}
	if (!heldKeyCodes.has(evt.code)) return;
	const inDialog = isBehindOpenDialog(evt) || dialogDownCodes.has(evt.code);
	dialogDownCodes.delete(evt.code);

	const code = heldKeyCodes.get(evt.code) ?? shortcutKeyFromEvent(evt);

	if (currentTriggerMode === KeyBindingTriggerMode.KeyUp) {
		dispatchPressingKeys(code, evt, false, inDialog);
	}

	pressingKeys.delete(code);
	keyDownTimes.delete(code);
	heldKeyCodes.delete(evt.code);
});
window.addEventListener("blur", clearPressingKeys);
window.addEventListener("focus", clearPressingKeys);
// The layout can change while another window has focus.
window.addEventListener("focus", loadLayoutLabels);
loadLayoutLabels();

export function forceInvokeKeyBindingAtom(
	store: ReturnType<typeof createStore>,
	thisAtom: ReturnType<typeof atomWithKeybindingStorage>,
	evt?: MouseEvent | KeyboardEvent | TouchEvent,
) {
	const keyBinding = store.get(thisAtom);
	const joined = getShortcutKey(keyBinding);
	const callbacks = registeredAtomBindings.get(thisAtom);

	if (callbacks) {
		const downTimeOffset = 0;
		const eventTime = evt?.timeStamp ?? performance.now();

		const e: KeyBindingEvent = {
			downTime: eventTime,
			downTimeOffset,
			triggerTime: eventTime,
		};
		for (const cb of callbacks) {
			try {
				cb(e);
			} catch (err) {
				warn("Error in key binding ", joined, "callback", err);
			}
		}
		evt?.preventDefault();
		evt?.stopPropagation();
		evt?.stopImmediatePropagation();
	}
}

// From https://wangchujiang.com/hotkeys-js/
export function isEditing(event: KeyboardEvent | MouseEvent) {
	return isEditingElement(event) || isBehindOpenDialog(event);
}

function isEditingElement(event: KeyboardEvent | MouseEvent) {
	const checkElement = (target: HTMLElement | null) => {
		const tagName = target?.tagName;
		return (
			target?.isContentEditable ||
			tagName === "INPUT" ||
			tagName === "SELECT" ||
			tagName === "TEXTAREA" ||
			// A focused slider owns the arrow, Home/End and Page keys.
			target?.getAttribute?.("role") === "slider" ||
			!!currentKeyDownEvent ||
			!!currentKeyUpEvent
		);
	};
	return (
		checkElement((event.target || event.srcElement) as HTMLElement | null) ||
		checkElement(document.activeElement as HTMLElement | null)
	);
}

/**
 * Plain keys (Space, arrows, letters) belong to an open dialog, not to the
 * editor behind it. Chords with Ctrl, Cmd or Alt still reach their actions.
 * A popover leaves the editor usable, so it only keeps them while focus is
 * inside it, plus Escape, which closes it.
 */
function isBehindOpenDialog(event: KeyboardEvent | MouseEvent) {
	if (event.ctrlKey || event.metaKey || event.altKey) return false;
	const open = document.querySelectorAll?.(
		'[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]',
	);
	return [...(open ?? [])].some(
		(overlay) =>
			!isPopover(overlay) ||
			("key" in event && event.key === "Escape") ||
			overlay.contains(document.activeElement),
	);
}

export function registerKeyBindings(
	cfg: KeyBindingsConfig,
	callback: KeyBindingCallback,
	repeat = false,
	/** Keep running while a dialog is open, when plain keys otherwise stay with the dialog. */
	allowInDialogs = false,
) {
	if (cfg.length === 0) {
		return () => {};
	}
	if (repeat) repeatingCallbacks.add(callback);
	if (allowInDialogs) dialogCallbacks.add(callback);
	const joined = getShortcutKey(cfg);
	let set = registeredKeyBindings.get(joined);
	if (!set) {
		set = new Set();
		registeredKeyBindings.set(joined, set);
	}
	set.add(callback);
	return () => {
		set?.delete(callback);
		if (set?.size === 0) registeredKeyBindings.delete(joined);
	};
}

export function useKeyBinding(
	cfg: KeyBindingsConfig,
	callback: KeyBindingCallback,
	deps?: DependencyList,
) {
	useEffect(() => {
		return registerKeyBindings(cfg, callback);
	}, [cfg, callback, ...(deps || [])]);
}

/**
 * Registers an action's shortcut. With `doublePress`, the shortcut only runs it
 * on a second press in quick succession; the callback on the atom (used by the
 * command palette and on-screen controls) still runs it at once.
 */
export function registerKeyBindingAtom(
	thisAtom: ReturnType<typeof atomWithKeybindingStorage>,
	cfg: KeyBindingsConfig,
	callback: KeyBindingCallback,
	doublePress = false,
	repeat = false,
) {
	// On-screen timing controls invoke an action even when its shortcut is unbound.
	let callbacks = registeredAtomBindings.get(thisAtom);
	if (!callbacks) {
		callbacks = new Set();
		registeredAtomBindings.set(thisAtom, callbacks);
	}
	callbacks.add(callback);
	const unregisterShortcut = doublePress
		? registerDoubleKeyBindings(cfg, callback)
		: registerKeyBindings(cfg, callback, repeat);
	return () => {
		unregisterShortcut();
		callbacks?.delete(callback);
		if (callbacks?.size === 0) registeredAtomBindings.delete(thisAtom);
	};
}

/**
 * Extra shortcuts for an action beyond its stored primary binding. The keyboard
 * module installs the resolver; without it there are no extras.
 */
type ExtraKeyBindingsResolver = (
	binding: ReturnType<typeof atomWithKeybindingStorage>,
) => Atom<KeyBindingsConfig[]> | undefined;
let extraKeyBindingsResolver: ExtraKeyBindingsResolver | undefined;
const NO_EXTRA_KEY_BINDINGS = atom<KeyBindingsConfig[]>([]);

export function setExtraKeyBindingsResolver(
	resolver: ExtraKeyBindingsResolver | undefined,
) {
	extraKeyBindingsResolver = resolver;
}

export function useExtraKeyBindings(
	thisAtom: ReturnType<typeof atomWithKeybindingStorage>,
): KeyBindingsConfig[] {
	return useAtomValue(
		extraKeyBindingsResolver?.(thisAtom) ?? NO_EXTRA_KEY_BINDINGS,
	);
}

/**
 * Whether an action is set to "Press twice to run". The keyboard module
 * installs the resolver; without it every action runs on one press.
 */
type DoublePressResolver = (
	binding: ReturnType<typeof atomWithKeybindingStorage>,
) => Atom<boolean> | undefined;
let doublePressResolver: DoublePressResolver | undefined;
const SINGLE_PRESS = atom(false);

export function setDoublePressResolver(
	resolver: DoublePressResolver | undefined,
) {
	doublePressResolver = resolver;
}

export function useDoublePress(
	thisAtom: ReturnType<typeof atomWithKeybindingStorage>,
): boolean {
	return useAtomValue(doublePressResolver?.(thisAtom) ?? SINGLE_PRESS);
}

/** Registers each extra shortcut once, skipping any that repeat the primary. */
export function registerExtraKeyBindings(
	primary: KeyBindingsConfig,
	extras: readonly KeyBindingsConfig[],
	callback: KeyBindingCallback,
	doublePress = false,
	repeat = false,
) {
	const register = (keys: KeyBindingsConfig, cb: KeyBindingCallback) =>
		doublePress
			? registerDoubleKeyBindings(keys, cb)
			: registerKeyBindings(keys, cb, repeat);
	const seen = new Set([getShortcutKey(primary)]);
	const unregister: Array<() => void> = [];
	for (const extra of extras) {
		const joined = getShortcutKey(extra);
		if (extra.length === 0 || seen.has(joined)) continue;
		seen.add(joined);
		unregister.push(register(extra, callback));
	}
	return () => {
		for (const fn of unregister) fn();
	};
}

/**
 * Runs `callback` on the action's shortcuts. With `repeat`, holding the key
 * keeps calling it on every OS key repeat (marked `repeat: true`); "Press
 * twice to run" turns that off.
 */
export function useKeyBindingAtom(
	thisAtom: ReturnType<typeof atomWithKeybindingStorage>,
	callback: KeyBindingCallback,
	deps?: DependencyList,
	options?: { repeat?: boolean },
): KeyBindingsConfig {
	const keyBindings = useAtomValue(thisAtom);
	const extraKeyBindings = useExtraKeyBindings(thisAtom);
	const doublePress = useDoublePress(thisAtom);
	const repeat = options?.repeat ?? false;
	useEffect(() => {
		const unregister = registerKeyBindingAtom(
			thisAtom,
			keyBindings,
			callback,
			doublePress,
			repeat,
		);
		const unregisterExtras = registerExtraKeyBindings(
			keyBindings,
			extraKeyBindings,
			callback,
			doublePress,
			repeat,
		);
		return () => {
			unregister();
			unregisterExtras();
		};
	}, [
		thisAtom,
		keyBindings,
		extraKeyBindings,
		callback,
		doublePress,
		repeat,
		...(deps || []),
	]);
	return keyBindings;
}

/** How quickly the second press must follow for "Press twice to run". */
export const DOUBLE_PRESS_WINDOW_MS = 350;

export function registerDoubleKeyBindings(
	cfg: KeyBindingsConfig,
	callback: KeyBindingCallback,
) {
	if (cfg.length === 0) return () => {};
	let lastPressTime = -Infinity;
	let pending: { code: string; downTime: number } | undefined;
	const joinedKey = getShortcutKey(cfg);
	const reset = () => {
		lastPressTime = -Infinity;
		pending = undefined;
	};
	const trigger = (evt: KeyboardEvent, keyDownTime: number) => {
		if (evt.timeStamp - lastPressTime <= DOUBLE_PRESS_WINDOW_MS) {
			callback({
				downTime: keyDownTime,
				downTimeOffset: evt.timeStamp - keyDownTime,
				triggerTime: evt.timeStamp,
			});
			// This capture listener consumes the event before the dispatcher sees it.
			if (evt.type === "keyup") {
				const code = heldKeyCodes.get(evt.code) ?? shortcutKeyFromEvent(evt);
				pressingKeys.delete(code);
				keyDownTimes.delete(code);
				heldKeyCodes.delete(evt.code);
			}
			evt.preventDefault();
			evt.stopPropagation();
			evt.stopImmediatePropagation();
			lastPressTime = -Infinity;
		} else {
			lastPressTime = evt.timeStamp;
		}
	};
	const onKeyDown = (evt: KeyboardEvent) => {
		if (isEditing(evt)) {
			reset();
			return;
		}
		if (evt.repeat || evt.isComposing || evt.key === "Process") return;
		const keys = [
			...(evt.ctrlKey ? ["Control"] : []),
			...(evt.metaKey ? ["Meta"] : []),
			...(evt.altKey ? ["Alt"] : []),
			...(evt.shiftKey ? ["Shift"] : []),
			shortcutKeyFromEvent(evt),
		];
		if (getShortcutKey(keys) !== joinedKey) {
			const code = shortcutKeyFromEvent(evt);
			if (
				MODIFIER_ORDER.includes(code) &&
				normalizeKeyBindings(cfg).includes(code)
			)
				return;
			reset();
			return;
		}
		if (currentTriggerMode === KeyBindingTriggerMode.KeyDown) {
			trigger(evt, evt.timeStamp);
		} else {
			pending = { code: evt.code, downTime: evt.timeStamp };
		}
	};
	const onKeyUp = (evt: KeyboardEvent) => {
		if (isEditing(evt)) {
			reset();
			return;
		}
		if (pending?.code !== evt.code) return;
		if (currentTriggerMode === KeyBindingTriggerMode.KeyUp) {
			trigger(evt, pending.downTime);
		}
		pending = undefined;
	};
	window.addEventListener("keydown", onKeyDown, { capture: true });
	window.addEventListener("keyup", onKeyUp, { capture: true });
	window.addEventListener("blur", reset);
	return () => {
		window.removeEventListener("keydown", onKeyDown, { capture: true });
		window.removeEventListener("keyup", onKeyUp, { capture: true });
		window.removeEventListener("blur", reset);
	};
}

let currentKeyDownEvent: ((evt: KeyboardEvent) => void) | undefined;
let currentKeyUpEvent: ((evt: KeyboardEvent) => void) | undefined;
let currentRecordingReject: ((reason: Error) => void) | undefined;

export function stopRecordingShortcut() {
	window.removeEventListener("blur", stopRecordingShortcut);
	if (currentKeyDownEvent) {
		window.removeEventListener("keydown", currentKeyDownEvent, {
			capture: true,
		});
		currentKeyDownEvent = undefined;
	}
	if (currentKeyUpEvent) {
		window.removeEventListener("keyup", currentKeyUpEvent, { capture: true });
		currentKeyUpEvent = undefined;
	}
	clearPressingKeys();
	currentRecordingReject?.(new Error("User canceled"));
	currentRecordingReject = undefined;
}

export function recordShortcut(): Promise<KeyBindingsConfig> {
	return new Promise((resolve, reject) => {
		stopRecordingShortcut();
		const recorded = new Set<string>();
		const stack = new Set<string>();
		const onKeyDown = (evt: KeyboardEvent) => {
			if (evt.isComposing || evt.key === "Process") return;
			// A modifier held before recording started (or whose own keydown was
			// missed) still shows on the event, so Ctrl+P can't be stored as P.
			if (evt.ctrlKey) recorded.add("Control");
			if (evt.metaKey) recorded.add("Meta");
			if (evt.altKey) recorded.add("Alt");
			if (evt.shiftKey) recorded.add("Shift");
			recorded.add(shortcutKeyFromEvent(evt));
			stack.add(evt.code);
			evt.preventDefault();
			evt.stopPropagation();
			evt.stopImmediatePropagation();
		};
		const onKeyUp = (evt: KeyboardEvent) => {
			if (!stack.has(evt.code)) return;
			stack.delete(evt.code);
			if (stack.size === 0) {
				// Only modifiers so far: keep listening for the key they go with.
				if (![...recorded].some((key) => !MODIFIER_ORDER.includes(key))) {
					recorded.clear();
					evt.preventDefault();
					evt.stopPropagation();
					evt.stopImmediatePropagation();
					return;
				}
				currentRecordingReject = undefined;
				stopRecordingShortcut();
				if (recorded.size === 1 && recorded.has("Escape")) {
					reject(new Error("User canceled"));
				} else {
					resolve([...recorded]);
				}
			}
			evt.preventDefault();
			evt.stopPropagation();
			evt.stopImmediatePropagation();
		};
		currentKeyDownEvent = onKeyDown;
		currentKeyUpEvent = onKeyUp;
		currentRecordingReject = reject;
		// Switching window or app mid-recording would otherwise leave it eating keys.
		window.addEventListener("blur", stopRecordingShortcut, { once: true });
		// Capture before dialog Escape handlers so canceling keeps Preferences open.
		window.addEventListener("keydown", onKeyDown, { capture: true });
		window.addEventListener("keyup", onKeyUp, { capture: true });
	});
}
