import type { AppearancePreset } from "$/modules/settings/states";
import { COLOR_SLOT_IDS, type ColorSlotId } from "./appearance-slots";
import { clampGlassBlur } from "./glass-blur";

/**
 * The built-in looks. They are data, never stored: the active one is worked
 * out from the current settings. Only the design toggle exists as a theme
 * switch, so there are two, and "Classic" is whatever the classic theme does
 * (it follows the system's light or dark mode).
 *
 * A look sets the palette: the design toggle and the Fine-tune color
 * overrides. Accent, background and font are their own rows on the page, so a
 * look leaves them alone and changing one of them doesn't turn the look into
 * "Custom".
 */
export type BuiltInLookId = "spicy-lyrics" | "classic";

export interface BuiltInLook {
	id: BuiltInLookId;
	spicyLyricsDesign: boolean;
}

export const BUILT_IN_LOOKS: readonly BuiltInLook[] = [
	{ id: "spicy-lyrics", spicyLyricsDesign: true },
	{ id: "classic", spicyLyricsDesign: false },
];

export interface LookState {
	spicyLyricsDesign: boolean;
	legacyDarkTheme: boolean;
	colorSlots: Record<ColorSlotId, string>;
}

/** The settings a built-in look applies, in the shape the preset loader takes. */
export function builtInLookSettings(
	look: BuiltInLook,
): AppearancePreset["settings"] {
	const settings: Record<string, unknown> = {
		spicyLyricsDesign: look.spicyLyricsDesign,
	};
	// The design ignores the classic dark palette, so only Classic resets it.
	if (!look.spicyLyricsDesign) settings.legacyDarkTheme = false;
	for (const id of COLOR_SLOT_IDS) settings[id] = "";
	return settings as AppearancePreset["settings"];
}

export function matchesBuiltInLook(look: BuiltInLook, state: LookState) {
	if (state.spicyLyricsDesign !== look.spicyLyricsDesign) return false;
	if (!look.spicyLyricsDesign && state.legacyDarkTheme) return false;
	return COLOR_SLOT_IDS.every((id) => state.colorSlots[id] === "");
}

/**
 * Presets come from storage and older versions, so numbers can arrive as
 * strings and arrays as fresh copies.
 */
export function sameSettingValue(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (
		(typeof a === "number" || typeof a === "string") &&
		(typeof b === "number" || typeof b === "string") &&
		(typeof a === "number" || typeof b === "number")
	) {
		const x = Number(a);
		const y = Number(b);
		return a !== "" && b !== "" && Number.isFinite(x) && x === y;
	}
	if (typeof a === "object" && typeof b === "object" && a && b)
		return JSON.stringify(a) === JSON.stringify(b);
	return false;
}

/**
 * A saved preset is active when everything it saved still holds. Fields it
 * doesn't have (older presets) and fields today's settings don't know (old
 * keys) are skipped, the same way loading a preset skips them.
 */
export function presetMatches(
	preset: AppearancePreset["settings"],
	current: AppearancePreset["settings"],
): boolean {
	let compared = 0;
	for (const [key, value] of Object.entries(preset)) {
		if (value === undefined || !(key in current)) continue;
		compared++;
		// Loading clamps the blur, so compare what loading would have set.
		const saved = key === "glassBlur" ? clampGlassBlur(Number(value)) : value;
		if (!sameSettingValue(saved, current[key as keyof typeof current]))
			return false;
	}
	return compared > 0;
}

export type ActiveLook =
	| { kind: "preset"; id: string }
	| { kind: "builtIn"; id: BuiltInLookId }
	/** Nothing matches: the page shows "Custom". */
	| { kind: "custom" };

/**
 * The one look to mark. A saved preset and a built-in can both hold (a preset
 * saved from a fresh install); the preset wins, since it says more.
 */
export function findActiveLook(
	state: LookState,
	presets: readonly AppearancePreset[],
	current: AppearancePreset["settings"],
): ActiveLook {
	const preset = presets.find((p) => presetMatches(p.settings, current));
	if (preset) return { kind: "preset", id: preset.id };
	const builtIn = BUILT_IN_LOOKS.find((look) =>
		matchesBuiltInLook(look, state),
	);
	if (builtIn) return { kind: "builtIn", id: builtIn.id };
	return { kind: "custom" };
}
