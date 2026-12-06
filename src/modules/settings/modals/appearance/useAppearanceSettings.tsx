import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
	logoColorCustomAtom,
	logoColorPresetAtom,
} from "$/modules/logo-color/states";
import { appearanceSlotValuesAtom } from "$/modules/settings/logic/appearance-slots";
import {
	accentColorAtom,
	appearanceEditorModeAtom,
	appearancePresetsAtom,
	appFontAtom,
	appFontStyleAtom,
	appFontWeightAtom,
	appLayoutOrderAtom,
	backgroundModeAtom,
	customAccentColorAtom,
	customFontDataAtom,
	customFontNameAtom,
	customGradientAngleAtom,
	customGradientCenterAtom,
	customGradientColorsAtom,
	customGradientOpacityAtom,
	customGradientSizeAtom,
	customGradientTypeAtom,
	glassmorphismBlurAtom,
	interfaceScaleAtom,
	legacyDarkThemeAtom,
	selectedGradientAtom,
	spicyLyricsDesignAtom,
	useCustomAccentAtom,
	useCustomGradientAtom,
} from "$/modules/settings/states/index.ts";
import {
	systemAccentAtom,
	useSystemAccentAtom,
} from "$/modules/settings/system-accent";
import { isDarkThemeAtom } from "$/states/main.ts";
import {
	customBackgroundBlurAtom,
	customBackgroundBrightnessAtom,
	customBackgroundImageAtom,
	customBackgroundImageKeyAtom,
	customBackgroundMaskAtom,
	customBackgroundOpacityAtom,
} from "../customBackground";
export function useAppearanceSettings() {
	const store = useStore();
	const [accentColor, setAccentColor] = useAtom(accentColorAtom);
	const [useCustomAccent, setUseCustomAccent] = useAtom(useCustomAccentAtom);
	const [customAccentColor, setCustomAccentColor] = useAtom(
		customAccentColorAtom,
	);
	const [useSystemAccent, setUseSystemAccent] = useAtom(useSystemAccentAtom);
	const systemAccent = useAtomValue(systemAccentAtom);
	const [spicyLyricsDesign, setSpicyLyricsDesign] = useAtom(
		spicyLyricsDesignAtom,
	);
	const [logoColorPreset, setLogoColorPreset] = useAtom(logoColorPresetAtom);
	const [logoColorCustom, setLogoColorCustom] = useAtom(logoColorCustomAtom);
	// The Spicy Lyrics design is dark-only, so preview the dark scale under it.
	const isDarkTheme = useAtomValue(isDarkThemeAtom) || spicyLyricsDesign;
	const [backgroundMode, setBackgroundMode] = useAtom(backgroundModeAtom);
	const [selectedGradient, setSelectedGradient] = useAtom(selectedGradientAtom);
	const [useCustomGradient, setUseCustomGradient] = useAtom(
		useCustomGradientAtom,
	);
	const [customGradientColors, setCustomGradientColors] = useAtom(
		customGradientColorsAtom,
	);
	const [customGradientType, setCustomGradientType] = useAtom(
		customGradientTypeAtom,
	);
	const [customGradientOpacity, setCustomGradientOpacity] = useAtom(
		customGradientOpacityAtom,
	);
	const [customGradientCenter, setCustomGradientCenter] = useAtom(
		customGradientCenterAtom,
	);
	const [customGradientAngle, setCustomGradientAngle] = useAtom(
		customGradientAngleAtom,
	);
	const [customGradientSize, setCustomGradientSize] = useAtom(
		customGradientSizeAtom,
	);
	const [editorMode, setEditorMode] = useAtom(appearanceEditorModeAtom);
	const [legacyDarkTheme, setLegacyDarkTheme] = useAtom(legacyDarkThemeAtom);
	/** The Fine-tune colors and sizes, which their rows read and write themselves. */
	const slotValues = useAtomValue(appearanceSlotValuesAtom);
	const [presets, setPresets] = useAtom(appearancePresetsAtom);
	const [layoutOrder, setLayoutOrder] = useAtom(appLayoutOrderAtom);
	const [appFont, setAppFont] = useAtom(appFontAtom);
	const [appFontWeight, setAppFontWeight] = useAtom(appFontWeightAtom);
	const [appFontStyle, setAppFontStyle] = useAtom(appFontStyleAtom);
	const [customFontName, setCustomFontName] = useAtom(customFontNameAtom);
	const [customFontData, setCustomFontData] = useAtom(customFontDataAtom);
	const [customBackgroundOpacity, setCustomBackgroundOpacity] = useAtom(
		customBackgroundOpacityAtom,
	);
	const [customBackgroundMask, setCustomBackgroundMask] = useAtom(
		customBackgroundMaskAtom,
	);
	const [customBackgroundBlur, setCustomBackgroundBlur] = useAtom(
		customBackgroundBlurAtom,
	);
	const [customBackgroundBrightness, setCustomBackgroundBrightness] = useAtom(
		customBackgroundBrightnessAtom,
	);
	const customBackgroundImageKey = useAtomValue(customBackgroundImageKeyAtom);
	const setCustomBackgroundImage = useSetAtom(customBackgroundImageAtom);
	const [glassBlur, setGlassBlur] = useAtom(glassmorphismBlurAtom);
	const [interfaceScale, setInterfaceScale] = useAtom(interfaceScaleAtom);
	const [interfaceScaleDraft, setInterfaceScaleDraft] =
		useState(interfaceScale);
	useEffect(() => {
		setInterfaceScaleDraft(interfaceScale);
	}, [interfaceScale]);
	const { t } = useTranslation();
	return {
		store,
		accentColor,
		setAccentColor,
		useCustomAccent,
		setUseCustomAccent,
		customAccentColor,
		setCustomAccentColor,
		useSystemAccent,
		setUseSystemAccent,
		systemAccent,
		isDarkTheme,
		backgroundMode,
		setBackgroundMode,
		selectedGradient,
		setSelectedGradient,
		useCustomGradient,
		setUseCustomGradient,
		customGradientColors,
		setCustomGradientColors,
		customGradientType,
		setCustomGradientType,
		customGradientOpacity,
		setCustomGradientOpacity,
		customGradientCenter,
		setCustomGradientCenter,
		customGradientAngle,
		setCustomGradientAngle,
		customGradientSize,
		setCustomGradientSize,
		editorMode,
		setEditorMode,
		legacyDarkTheme,
		setLegacyDarkTheme,
		spicyLyricsDesign,
		setSpicyLyricsDesign,
		logoColorPreset,
		setLogoColorPreset,
		logoColorCustom,
		setLogoColorCustom,
		slotValues,
		presets,
		setPresets,
		layoutOrder,
		setLayoutOrder,
		appFont,
		setAppFont,
		appFontWeight,
		setAppFontWeight,
		appFontStyle,
		setAppFontStyle,
		customFontName,
		setCustomFontName,
		customFontData,
		setCustomFontData,
		customBackgroundOpacity,
		setCustomBackgroundOpacity,
		customBackgroundMask,
		setCustomBackgroundMask,
		customBackgroundBlur,
		setCustomBackgroundBlur,
		customBackgroundBrightness,
		setCustomBackgroundBrightness,
		customBackgroundImageKey,
		setCustomBackgroundImage,
		glassBlur,
		setGlassBlur,
		interfaceScale,
		setInterfaceScale,
		interfaceScaleDraft,
		setInterfaceScaleDraft,
		t,
	};
}
export type AppearanceSettings = ReturnType<typeof useAppearanceSettings>;
