import {
	type AppearanceSlotValues,
	COLOR_SLOT_IDS,
	NUMBER_SLOT_IDS,
} from "$/modules/settings/logic/appearance-slots";
import type { AppearancePreset } from "$/modules/settings/states";
import type { AppearanceSettings } from "./useAppearanceSettings";

/** Saved by a preset besides the Fine-tune slots. */
const PRESET_FIELDS = [
	"accentColor",
	"useCustomAccent",
	"customAccentColor",
	"glassBlur",
	"appFont",
	"interfaceScale",
	"customBackgroundImageKey",
	"appFontWeight",
	"appFontStyle",
	"customFontName",
	"customFontData",
	"customBackgroundOpacity",
	"customBackgroundMask",
	"customBackgroundBlur",
	"customBackgroundBrightness",
	"backgroundMode",
	"selectedGradient",
	"useCustomGradient",
	"customGradientColors",
	"customGradientType",
	"customGradientOpacity",
	"customGradientCenter",
	"customGradientAngle",
	"customGradientSize",
	"layoutOrder",
	"legacyDarkTheme",
	"spicyLyricsDesign",
	"logoColorPreset",
	"logoColorCustom",
] as const satisfies readonly (keyof AppearanceSettings)[];

export type PresetSnapshotInput = Pick<
	AppearanceSettings,
	(typeof PRESET_FIELDS)[number]
> &
	AppearanceSlotValues;

/** Copies what a preset saves; anything else in the input (dialog state) is left out. */
export function capturePresetSettings(
	input: PresetSnapshotInput,
): AppearancePreset["settings"] {
	const settings: Record<string, unknown> = {};
	for (const key of [...PRESET_FIELDS, ...COLOR_SLOT_IDS, ...NUMBER_SLOT_IDS])
		settings[key] = input[key];
	return settings as AppearancePreset["settings"];
}
