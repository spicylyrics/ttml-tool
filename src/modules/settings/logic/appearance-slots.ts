import { atom, type Getter, type Setter, type WritableAtom } from "jotai";
import type { RESET } from "jotai/utils";
import {
	advActiveLineBgAtom,
	advAudioBarBgAtom,
	advAudioBarTextAtom,
	advancedPrimaryTextColorAtom,
	advancedSecondaryTextColorAtom,
	advancedWaveformColorAtom,
	advancedWaveformProgressColorAtom,
	advChipBorderRadiusAtom,
	advChipGapAtom,
	advChipPaddingHorizontalAtom,
	advChipPaddingVerticalAtom,
	advEditorBgAtom,
	advGeniusHeaderColorAtom,
	advGlobalBorderRadiusAtom,
	advGlobalBorderWidthAtom,
	advLineHoverBgAtom,
	advRomanizationColorAtom,
	advScrollbarColorAtom,
	advSelectionColorAtom,
	advShadowIntensityAtom,
	advTitlebarBgAtom,
	advTranslationColorAtom,
} from "../states/index.ts";

type StoredAtom<T> = WritableAtom<
	T,
	[T | typeof RESET | ((prev: T) => T | typeof RESET)],
	void
>;

/** Where a slot is listed on the Appearance page. */
export type AppearanceSlotGroup = "text" | "editor" | "playback" | "window";

interface SlotBase {
	group: AppearanceSlotGroup;
	/** i18n key of the row label. */
	labelKey: string;
	/** English fallback for the label. */
	label: string;
}

export interface ColorSlot extends SlotBase {
	kind: "color";
	atom: StoredAtom<string>;
	/** What the app paints while the slot is unset, as the CSS its consumer falls back to. */
	fallback: string;
}

export interface NumberSlot extends SlotBase {
	kind: "number";
	atom: StoredAtom<number>;
	/** The atom's own default, so Reset gives what a fresh install has. */
	defaultValue: number;
	min: number;
	max: number;
	step: number;
	unit: string;
}

/**
 * The appearance overrides, keyed by the name presets have always saved them
 * under. Storage keys live on the atoms and never change here, so saved
 * presets and backups keep working.
 */
export const COLOR_SLOTS = {
	advPrimaryText: {
		kind: "color",
		atom: advancedPrimaryTextColorAtom,
		group: "text",
		labelKey: "settings.appearance.advanced.primaryText",
		label: "Primary text color",
		fallback: "var(--gray-12)",
	},
	advSecondaryText: {
		kind: "color",
		atom: advancedSecondaryTextColorAtom,
		group: "text",
		labelKey: "settings.appearance.advanced.secondaryText",
		label: "Secondary text color",
		fallback: "var(--gray-11)",
	},
	vEditorBg: {
		kind: "color",
		atom: advEditorBgAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.editorCanvas",
		label: "Editor canvas",
		fallback: "var(--editor-bg, var(--color-background))",
	},
	vActiveLine: {
		kind: "color",
		atom: advActiveLineBgAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.activeLineHighlight",
		label: "Active line highlight",
		fallback: "var(--active-line-bg, var(--accent-a3))",
	},
	vLineHover: {
		kind: "color",
		atom: advLineHoverBgAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.lineHoverEffect",
		label: "Line hover effect",
		fallback: "var(--line-hover-bg, var(--accent-a3))",
	},
	vSelection: {
		kind: "color",
		atom: advSelectionColorAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.selectionHighlight",
		label: "Selection highlight",
		fallback: "var(--selection-color, var(--accent-a5))",
	},
	vRomanColor: {
		kind: "color",
		atom: advRomanizationColorAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.romanizationText",
		label: "Romanization text",
		fallback: "var(--romanization-color, var(--gray-12))",
	},
	vTransColor: {
		kind: "color",
		atom: advTranslationColorAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.translationText",
		label: "Translation text",
		fallback: "var(--translation-color, var(--gray-12))",
	},
	vGeniusHeaderColor: {
		kind: "color",
		atom: advGeniusHeaderColorAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.geniusHeaderColor",
		label: "Genius header color",
		// Section pills without a type use gray ink; typed ones use their hue.
		fallback: "var(--gray-12)",
	},
	vAudioBarBg: {
		kind: "color",
		atom: advAudioBarBgAtom,
		group: "playback",
		labelKey: "settings.appearance.advanced.audioBarColor",
		label: "Audio bar color",
		fallback: "var(--audio-bar-bg, var(--color-panel-solid))",
	},
	vAudioBarText: {
		kind: "color",
		atom: advAudioBarTextAtom,
		group: "playback",
		labelKey: "settings.appearance.advanced.audioBarText",
		label: "Audio bar text",
		fallback: "var(--audio-bar-text, var(--gray-12))",
	},
	advWaveformColor: {
		kind: "color",
		atom: advancedWaveformColorAtom,
		group: "playback",
		labelKey: "settings.appearance.advanced.waveformInactive",
		label: "Waveform inactive",
		fallback: "var(--accent-a4)",
	},
	advWaveformProgress: {
		kind: "color",
		atom: advancedWaveformProgressColorAtom,
		group: "playback",
		labelKey: "settings.appearance.advanced.waveformProgress",
		label: "Waveform progress",
		fallback: "var(--accent-a11)",
	},
	vTitlebarBg: {
		kind: "color",
		atom: advTitlebarBgAtom,
		group: "window",
		labelKey: "settings.appearance.advanced.titlebarBackground",
		label: "Titlebar background",
		fallback: "var(--titlebar-bg, var(--color-panel-translucent))",
	},
	vScrollbar: {
		kind: "color",
		atom: advScrollbarColorAtom,
		group: "window",
		labelKey: "settings.appearance.advanced.scrollbarThumb",
		label: "Scrollbar thumb",
		fallback: "var(--scrollbar-thumb-color, var(--accent-a3))",
	},
	// Sidebar background, active item, menu hover, dialog background and dialog
	// border used to be listed here. Nothing in the app reads them, so they're
	// gone from the page, presets and reset. Their atoms and storage keys stay
	// in states/index.ts, so old presets and backups still load.
} satisfies Record<string, ColorSlot>;

export const NUMBER_SLOTS = {
	vChipRadius: {
		kind: "number",
		atom: advChipBorderRadiusAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.chipBorderRadius",
		label: "Chip border radius",
		defaultValue: 8,
		min: 0,
		max: 32,
		step: 1,
		unit: "px",
	},
	vChipGap: {
		kind: "number",
		atom: advChipGapAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.chipSpacing",
		label: "Chip spacing (gap)",
		defaultValue: 8,
		min: 0,
		max: 32,
		step: 1,
		unit: "px",
	},
	vChipPaddingV: {
		kind: "number",
		atom: advChipPaddingVerticalAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.chipPaddingVertical",
		label: "Chip padding (V)",
		defaultValue: 2,
		min: 0,
		max: 32,
		step: 1,
		unit: "px",
	},
	vChipPaddingH: {
		kind: "number",
		atom: advChipPaddingHorizontalAtom,
		group: "editor",
		labelKey: "settings.appearance.advanced.chipPaddingHorizontal",
		label: "Chip padding (H)",
		defaultValue: 8,
		min: 0,
		max: 32,
		step: 1,
		unit: "px",
	},
	vGlobalRadius: {
		kind: "number",
		atom: advGlobalBorderRadiusAtom,
		group: "window",
		labelKey: "settings.appearance.advanced.globalBorderRadius",
		label: "Global border radius",
		defaultValue: 12,
		min: 0,
		max: 40,
		step: 1,
		unit: "px",
	},
	vGlobalBorderWidth: {
		kind: "number",
		atom: advGlobalBorderWidthAtom,
		group: "window",
		labelKey: "settings.appearance.advanced.globalBorderWidth",
		label: "Global border width",
		defaultValue: 1,
		min: 0,
		max: 8,
		step: 1,
		unit: "px",
	},
	vShadow: {
		kind: "number",
		atom: advShadowIntensityAtom,
		group: "window",
		labelKey: "settings.appearance.advanced.shadowIntensity",
		label: "Shadow intensity",
		defaultValue: 1,
		min: 0,
		max: 10,
		step: 0.1,
		unit: "",
	},
} satisfies Record<string, NumberSlot>;

export type ColorSlotId = keyof typeof COLOR_SLOTS;
export type NumberSlotId = keyof typeof NUMBER_SLOTS;
export type AppearanceSlotId = ColorSlotId | NumberSlotId;

export type AppearanceSlotValues = { [K in ColorSlotId]: string } & {
	[K in NumberSlotId]: number;
};

export const COLOR_SLOT_IDS = Object.keys(COLOR_SLOTS) as ColorSlotId[];
export const NUMBER_SLOT_IDS = Object.keys(NUMBER_SLOTS) as NumberSlotId[];

/** Every slot's current value, read in one subscription. */
export const appearanceSlotValuesAtom = atom((get) => readAppearanceSlots(get));

export function readAppearanceSlots(get: Getter): AppearanceSlotValues {
	const values = {} as Record<string, string | number>;
	for (const id of COLOR_SLOT_IDS) values[id] = get(COLOR_SLOTS[id].atom);
	for (const id of NUMBER_SLOT_IDS) values[id] = get(NUMBER_SLOTS[id].atom);
	return values as AppearanceSlotValues;
}

/** Unset colors and default numbers, which is what a fresh install has. */
export function defaultAppearanceSlots(): AppearanceSlotValues {
	const values = {} as Record<string, string | number>;
	for (const id of COLOR_SLOT_IDS) values[id] = "";
	for (const id of NUMBER_SLOT_IDS) values[id] = NUMBER_SLOTS[id].defaultValue;
	return values as AppearanceSlotValues;
}

export function resetAppearanceSlots(set: Setter) {
	for (const id of COLOR_SLOT_IDS) set(COLOR_SLOTS[id].atom, "");
	for (const id of NUMBER_SLOT_IDS)
		set(NUMBER_SLOTS[id].atom, NUMBER_SLOTS[id].defaultValue);
}

/**
 * Applies the slots a preset saved. Older presets leave out the slots they
 * predate, and those keep their current value. Numbers may have been saved as
 * strings by old versions.
 */
export function applyAppearanceSlots(
	settings: Partial<Record<AppearanceSlotId, unknown>>,
	set: Setter,
) {
	for (const id of COLOR_SLOT_IDS) {
		const value = settings[id];
		if (typeof value === "string") set(COLOR_SLOTS[id].atom, value);
	}
	for (const id of NUMBER_SLOT_IDS) {
		const value = settings[id];
		if (value === undefined || value === null) continue;
		const number = Number(value);
		if (Number.isFinite(number)) set(NUMBER_SLOTS[id].atom, number);
	}
}
