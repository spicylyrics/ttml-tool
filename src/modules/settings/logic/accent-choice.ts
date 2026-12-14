import type { AppearancePresetSettings } from "$/modules/settings/states";

export type AccentName = AppearancePresetSettings["accentColor"];

/** The row of accent swatches, a spread of hues from the Radix scales. */
export const ACCENT_SWATCHES: readonly AccentName[] = [
	"red",
	"orange",
	"amber",
	"grass",
	"teal",
	"blue",
	"indigo",
	"violet",
	"pink",
	"gray",
];

export interface AccentState {
	spicyLyricsDesign: boolean;
	accentColor: AccentName;
	useCustomAccent: boolean;
	customAccentColor: string;
	useSystemAccent: boolean;
	/** Whether this system reports an accent at all. */
	systemAccentAvailable: boolean;
}

export type AccentChoice =
	| { kind: "default" }
	| { kind: "system" }
	| { kind: "named"; name: AccentName }
	| { kind: "custom" };

/**
 * The swatches to show: the fixed row, plus the saved Radix accent when it
 * isn't in it, so nobody's choice from the old 25-color grid disappears.
 */
export function accentSwatches(accentColor: AccentName): AccentName[] {
	return ACCENT_SWATCHES.includes(accentColor)
		? [...ACCENT_SWATCHES]
		: [...ACCENT_SWATCHES, accentColor];
}

/**
 * Which swatch is selected. Under the design a swatch is stored as a custom
 * accent (the design only recolors through a custom accent), so a custom hex
 * that equals a swatch's color counts as that swatch, in either look.
 */
export function accentChoice(
	state: AccentState,
	swatchHex: (name: AccentName) => string | null,
): AccentChoice {
	if (state.useCustomAccent) {
		const hex = state.customAccentColor.toLowerCase();
		const match = accentSwatches(state.accentColor).find(
			(name) => swatchHex(name)?.toLowerCase() === hex,
		);
		return match ? { kind: "named", name: match } : { kind: "custom" };
	}
	if (state.useSystemAccent && state.systemAccentAvailable)
		return { kind: "system" };
	if (state.spicyLyricsDesign) return { kind: "default" };
	return { kind: "named", name: state.accentColor };
}

export interface AccentUpdate {
	accentColor?: AccentName;
	useCustomAccent?: boolean;
	customAccentColor?: string;
	useSystemAccent?: boolean;
}

/** The settings to write for a choice. A swatch's hex is only needed under the design. */
export function accentUpdate(
	choice: AccentChoice | { kind: "custom"; hex: string },
	spicyLyricsDesign: boolean,
	swatchHex: (name: AccentName) => string | null,
): AccentUpdate | null {
	switch (choice.kind) {
		case "default":
			return { useCustomAccent: false, useSystemAccent: false };
		case "system":
			return { useCustomAccent: false, useSystemAccent: true };
		case "named": {
			if (!spicyLyricsDesign)
				return {
					accentColor: choice.name,
					useCustomAccent: false,
					useSystemAccent: false,
				};
			const hex = swatchHex(choice.name);
			return hex ? { useCustomAccent: true, customAccentColor: hex } : null;
		}
		case "custom":
			return "hex" in choice
				? { useCustomAccent: true, customAccentColor: choice.hex }
				: { useCustomAccent: true };
	}
}
