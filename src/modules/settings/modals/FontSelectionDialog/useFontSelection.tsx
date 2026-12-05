import { useAtom, useSetAtom } from "jotai";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { fontSelectionDialogAtom } from "$/states/dialogs";
import {
	appFontAtom,
	appFontStyleAtom,
	appFontWeightAtom,
	customFontDataAtom,
	customFontNameAtom,
	DEFAULT_APP_FONT,
} from "../../states/index.ts";
import { GOOGLE_FONTS, SYSTEM_FONTS } from "./catalog";
import { filterFonts, fontStack, getImportedFontName } from "./fontHelpers";
import { createInstalledFontCheck } from "./installedFonts";
export function useFontSelection() {
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useAtom(fontSelectionDialogAtom);
	const [appFont, setAppFont] = useAtom(appFontAtom);
	const [appFontWeight, setAppFontWeight] = useAtom(appFontWeightAtom);
	const [appFontStyle, setAppFontStyle] = useAtom(appFontStyleAtom);
	const setCustomFontData = useSetAtom(customFontDataAtom);
	const [customFontName, setCustomFontName] = useAtom(customFontNameAtom);
	const [searchQuery, setSearchQuery] = useState("");
	const fileInputRef = useRef<HTMLInputElement>(null);
	const filteredGoogleFonts = useMemo(() => {
		return filterFonts(GOOGLE_FONTS, searchQuery);
	}, [searchQuery]);
	// The catalog is a wish list; only offer what this machine actually has.
	const installedSystemFonts = useMemo(
		() => SYSTEM_FONTS.filter(createInstalledFontCheck()),
		[],
	);
	const filteredSystemFonts = useMemo(() => {
		return filterFonts(installedSystemFonts, searchQuery);
	}, [installedSystemFonts, searchQuery]);
	/** `stack` is saved as given. App.tsx loads a library font once it's the saved font. */
	const handleSelectFont = (stack: string) => setAppFont(stack);
	const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		const reader = new FileReader();
		reader.onload = (event) => {
			const dataUrl = event.target?.result as string;
			const fontName = getImportedFontName(file.name);
			setCustomFontData(dataUrl);
			setCustomFontName(fontName);
			setAppFont(fontStack(fontName));
			toast.success(
				t("settings.appearance.fontImportSuccess", "Font imported"),
			);
		};
		reader.readAsDataURL(file);
	};
	const clearCustomFont = () => {
		setCustomFontData(null);
		setCustomFontName(null);
		setAppFont(DEFAULT_APP_FONT);
	};
	return {
		t,
		isOpen,
		setIsOpen,
		appFont,
		setAppFont,
		appFontWeight,
		setAppFontWeight,
		appFontStyle,
		setAppFontStyle,
		setCustomFontData,
		customFontName,
		setCustomFontName,
		searchQuery,
		setSearchQuery,
		fileInputRef,
		filteredGoogleFonts,
		filteredSystemFonts,
		handleSelectFont,
		handleFileImport,
		clearCustomFont,
	};
}
export type FontSelection = ReturnType<typeof useFontSelection>;
