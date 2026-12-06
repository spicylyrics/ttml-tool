import { atom } from "jotai";
import { glassBlurApplies } from "../logic/appearance-css";
import { customBackgroundImageAtom } from "../modals/customBackground/storage";
import { backgroundGradients } from "./gradients";
import {
	backgroundModeAtom,
	liteEffectsAtom,
	selectedGradientAtom,
	spicyLyricsDesignAtom,
	useCustomGradientAtom,
} from "./index.ts";

/**
 * Set at startup on Windows builds without a system window backdrop, where the
 * app draws behind the window as if a custom background were set.
 */
export const noWindowBackdropAtom = atom(false);

/** A custom image or gradient shows behind the app. */
export const hasCustomBackgroundAtom = atom((get) => {
	const mode = get(backgroundModeAtom);
	// Each mode counts only its own source: Image with no image chosen is no
	// background, even though a gradient is always selected.
	if (mode === "image") return !!get(customBackgroundImageAtom);
	if (mode === "gradient")
		return (
			get(useCustomGradientAtom) ||
			backgroundGradients.some((g) => g.id === get(selectedGradientAtom))
		);
	return false;
});

/** Something shows through translucent panels, so they may stay translucent. */
export const hasBackgroundAtom = atom(
	(get) => get(noWindowBackdropAtom) || get(hasCustomBackgroundAtom),
);

export const glassBlurAppliesAtom = atom((get) =>
	glassBlurApplies({
		spicyLyricsDesign: get(spicyLyricsDesignAtom),
		hasBackground: get(hasBackgroundAtom),
		liteEffects: get(liteEffectsAtom),
	}),
);
