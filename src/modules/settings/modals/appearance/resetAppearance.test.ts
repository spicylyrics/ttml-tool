import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import {
	defaultAppearanceSlots,
	readAppearanceSlots,
} from "$/modules/settings/logic/appearance-slots";
import {
	advChipPaddingHorizontalAtom,
	advChipPaddingVerticalAtom,
	advGeniusHeaderColorAtom,
	appLayoutOrderAtom,
	glassmorphismBlurAtom,
	legacyDarkThemeAtom,
	legacySpaceLabelsAtom,
} from "$/modules/settings/states/index.ts";
import {
	DEFAULT_LAYOUT_ORDER,
	resetAdvancedOverrides,
	resetThemeExtras,
} from "./resetAppearance";

describe("resetAdvancedOverrides", () => {
	it("gives what a fresh install has, including the Genius header color and classic dark theme", () => {
		const store = createStore();
		store.set(advGeniusHeaderColorAtom, "#abcdef");
		store.set(legacySpaceLabelsAtom, true);
		store.set(legacyDarkThemeAtom, true);
		store.set(glassmorphismBlurAtom, 50);
		store.set(appLayoutOrderAtom, ["editor", "titlebar"]);

		resetAdvancedOverrides(store.set);

		expect(readAppearanceSlots(store.get)).toEqual(defaultAppearanceSlots());
		expect(store.get(legacyDarkThemeAtom)).toBe(false);
		// An Editing setting now, so a theme reset leaves it alone.
		expect(store.get(legacySpaceLabelsAtom)).toBe(true);
		expect(store.get(appLayoutOrderAtom)).toEqual(DEFAULT_LAYOUT_ORDER);
	});

	// Glass sits under Look now, so "Reset fine-tune" must not touch it.
	it("leaves glass to the full theme reset", () => {
		const store = createStore();
		store.set(glassmorphismBlurAtom, 50);
		resetAdvancedOverrides(store.set);
		expect(store.get(glassmorphismBlurAtom)).toBe(50);
		resetThemeExtras(store.set);
		expect(store.get(glassmorphismBlurAtom)).toBe(24);
	});

	// Reset used to set chip padding to 4 and 12px, which no fresh install has.
	it("resets chip padding to the atom defaults", () => {
		const fresh = createStore();
		const store = createStore();
		store.set(advChipPaddingVerticalAtom, 4);
		store.set(advChipPaddingHorizontalAtom, 12);
		resetAdvancedOverrides(store.set);
		expect(store.get(advChipPaddingVerticalAtom)).toBe(
			fresh.get(advChipPaddingVerticalAtom),
		);
		expect(store.get(advChipPaddingHorizontalAtom)).toBe(
			fresh.get(advChipPaddingHorizontalAtom),
		);
		expect(store.get(advChipPaddingVerticalAtom)).toBe(2);
		expect(store.get(advChipPaddingHorizontalAtom)).toBe(8);
	});
});
