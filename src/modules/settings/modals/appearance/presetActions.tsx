import { toast } from "react-toastify";
import type { LogoColorPreset } from "$/modules/logo-color/presets";
import { applyDefinedPresetSettings } from "$/modules/settings/logic/appearance-presets";
import { applyAppearanceSlots } from "$/modules/settings/logic/appearance-slots";
import { getPresetGlassBlur } from "$/modules/settings/logic/glass-blur";
import type { AppearancePreset } from "$/modules/settings/states/index.ts";
import { capturePresetSettings } from "./presetSettings";
import type { AppearanceSettings } from "./useAppearanceSettings";
export function createPresetActions(settings: AppearanceSettings) {
	const { store, presets, setPresets, setCustomBackgroundImage, t } = settings;
	const handleSavePreset = (name: string) => {
		if (!name.trim()) return;
		const newPreset: AppearancePreset = {
			id: Date.now().toString(),
			name: name.trim(),
			settings: capturePresetSettings({ ...settings, ...settings.slotValues }),
		};
		setPresets([...presets, newPreset]);
	};
	const handleLoadPreset = async (p: AppearancePreset) => {
		const s = p.settings;
		// Same image: skip the reload, so the rest applies at once (Undo, and the
		// design cross-fade, which only captures synchronous changes).
		if (
			s.customBackgroundImageKey !== undefined &&
			s.customBackgroundImageKey !== settings.customBackgroundImageKey
		) {
			const loaded = await setCustomBackgroundImage(s.customBackgroundImageKey);
			if (!loaded)
				toast.warning(
					t(
						"settings.appearance.presets.missingBackground",
						"This preset's background image is unavailable on this device. The current image was kept.",
					),
				);
		}
		// Skipped for the same font, so nothing waits (as with the image).
		if (
			s.customFontName !== undefined &&
			s.customFontName !== settings.customFontName
		)
			await settings.setImportedFont(
				s.customFontName
					? { name: s.customFontName, data: s.customFontData }
					: null,
			);
		applyDefinedPresetSettings(s, {
			appFont: settings.setAppFont,
			interfaceScale: settings.setInterfaceScale,
			appFontWeight: settings.setAppFontWeight,
			appFontStyle: settings.setAppFontStyle,
			customBackgroundOpacity: settings.setCustomBackgroundOpacity,
			customBackgroundMask: settings.setCustomBackgroundMask,
			customBackgroundBlur: settings.setCustomBackgroundBlur,
			customBackgroundBrightness: settings.setCustomBackgroundBrightness,
		});

		if (s.accentColor !== undefined) settings.setAccentColor(s.accentColor);
		if (s.useCustomAccent !== undefined)
			settings.setUseCustomAccent(!!s.useCustomAccent);
		if (s.customAccentColor !== undefined)
			settings.setCustomAccentColor(s.customAccentColor);
		const presetBlur = getPresetGlassBlur(s);
		if (presetBlur !== undefined) settings.setGlassBlur(presetBlur);

		if (s.backgroundMode !== undefined)
			settings.setBackgroundMode(s.backgroundMode);
		if (s.selectedGradient !== undefined)
			settings.setSelectedGradient(s.selectedGradient);
		if (s.useCustomGradient !== undefined)
			settings.setUseCustomGradient(!!s.useCustomGradient);
		if (s.customGradientColors !== undefined)
			settings.setCustomGradientColors(s.customGradientColors);
		if (s.customGradientType !== undefined)
			settings.setCustomGradientType(s.customGradientType);
		if (s.customGradientOpacity !== undefined)
			settings.setCustomGradientOpacity(Number(s.customGradientOpacity));
		if (s.customGradientCenter !== undefined)
			settings.setCustomGradientCenter(s.customGradientCenter);
		if (s.customGradientAngle !== undefined)
			settings.setCustomGradientAngle(Number(s.customGradientAngle));
		if (s.customGradientSize !== undefined)
			settings.setCustomGradientSize(Number(s.customGradientSize));
		if (s.legacyDarkTheme !== undefined)
			settings.setLegacyDarkTheme(!!s.legacyDarkTheme);
		// legacySpaceLabels in old presets is skipped: it's an Editing setting now.
		if (s.spicyLyricsDesign !== undefined)
			settings.setSpicyLyricsDesign(!!s.spicyLyricsDesign);
		// resolveLogoColor treats anything unknown as Default, so a stale or
		// hand-edited preset can't inject a color.
		if (s.logoColorPreset !== undefined)
			settings.setLogoColorPreset(s.logoColorPreset as LogoColorPreset);
		if (s.logoColorCustom !== undefined)
			settings.setLogoColorCustom(s.logoColorCustom);
		if (s.layoutOrder !== undefined) settings.setLayoutOrder(s.layoutOrder);

		applyAppearanceSlots(s, store.set);
	};
	return { handleSavePreset, handleLoadPreset };
}
