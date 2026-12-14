import type { Setter } from "jotai";
import { resetAppearanceSlots } from "$/modules/settings/logic/appearance-slots";
import { DEFAULT_GLASS_BLUR } from "$/modules/settings/logic/glass-blur";
import {
	appLayoutOrderAtom,
	glassmorphismBlurAtom,
	legacyDarkThemeAtom,
} from "$/modules/settings/states/index.ts";

export const DEFAULT_LAYOUT_ORDER = [
	"titlebar",
	"ribbonbar",
	"editor",
	"audio-controls",
];

/**
 * Resets everything under Fine-tune to what a fresh install has. Shared by the
 * theme reset and the Fine-tune reset, and driven by the slot list, so a new
 * override can't be missed by either.
 */
export function resetAdvancedOverrides(set: Setter) {
	resetAppearanceSlots(set);
	set(legacyDarkThemeAtom, false);
	set(appLayoutOrderAtom, DEFAULT_LAYOUT_ORDER);
}

/** The full theme reset's share beyond Fine-tune that lives here: glass sits with the background, under Look. */
export function resetThemeExtras(set: Setter) {
	set(glassmorphismBlurAtom, DEFAULT_GLASS_BLUR);
}
