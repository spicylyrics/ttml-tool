import { ArrowUpload16Regular, Delete16Regular } from "@fluentui/react-icons";
import { Box, Flex } from "@radix-ui/themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { OptionPicker } from "$/components/OptionPicker";
import {
	SearchSelect,
	type SearchSelectAction,
} from "$/components/SearchSelect";
import { GOOGLE_FONTS, SYSTEM_FONTS } from "$/modules/settings/fonts/catalog";
import {
	fontStack,
	getImportedFontName,
} from "$/modules/settings/fonts/fontHelpers";
import {
	buildFontOptions,
	type FontOption,
	matchSavedFont,
	savedFontLabel,
	typedFontStack,
} from "$/modules/settings/fonts/fontOptions";
import { loadGoogleFontPreview } from "$/modules/settings/fonts/googleFonts";
import { createInstalledFontCheck } from "$/modules/settings/fonts/installedFonts";
import {
	DEFAULT_APP_FONT,
	SPICY_LYRICS_FONT_STACK,
} from "$/modules/settings/states/index.ts";
import type { AppearanceSectionState } from "./sectionState";

/** A row set in its own font. Library rows fetch a tiny preview once they scroll into view. */
function FontRowLabel({ option }: { option: FontOption }) {
	const ref = useRef<HTMLSpanElement>(null);
	const { googleName } = option;
	useEffect(() => {
		const node = ref.current;
		if (!googleName || !node) return;
		const observer = new IntersectionObserver((entries) => {
			if (!entries.some((entry) => entry.isIntersecting)) return;
			loadGoogleFontPreview(googleName);
			observer.disconnect();
		});
		observer.observe(node);
		return () => observer.disconnect();
	}, [googleName]);
	return (
		<span ref={ref} style={{ fontFamily: option.previewFamily }}>
			{option.label}
		</span>
	);
}

const renderFontLabel = (option: FontOption) => (
	<FontRowLabel option={option} />
);

export const FontSection = ({
	appFont,
	setAppFont,
	appFontWeight,
	setAppFontWeight,
	appFontStyle,
	setAppFontStyle,
	customFontName,
	setImportedFont,
	spicyLyricsDesign,
	t,
}: Pick<
	AppearanceSectionState,
	| "appFont"
	| "setAppFont"
	| "appFontWeight"
	| "setAppFontWeight"
	| "appFontStyle"
	| "setAppFontStyle"
	| "customFontName"
	| "setImportedFont"
	| "spicyLyricsDesign"
	| "t"
>) => {
	const fileInputRef = useRef<HTMLInputElement>(null);
	// Measured up front, a few dozen canvas measurements: the list must be
	// complete when it opens, or the saved font's row isn't where the
	// highlight lands and Enter would pick the wrong font.
	const [installed] = useState(() =>
		SYSTEM_FONTS.filter(createInstalledFontCheck()),
	);

	const options = useMemo(
		() =>
			buildFontOptions({
				labels: {
					defaultLabel: t("settings.appearance.fontPicker.default", "Default"),
					defaultHint: spicyLyricsDesign ? "Geist" : "MiSans",
					defaultPreview: spicyLyricsDesign
						? SPICY_LYRICS_FONT_STACK
						: DEFAULT_APP_FONT,
					sans: t("settings.appearance.fontPicker.sans", "System sans"),
					serif: t("settings.appearance.fontPicker.serif", "System serif"),
					mono: t("settings.appearance.fontPicker.mono", "System mono"),
					standardGroup: t(
						"settings.appearance.defaultFonts",
						"Standard font stacks",
					),
					installedGroup: t("settings.appearance.systemFonts", "System fonts"),
					googleGroup: t(
						"settings.appearance.googleFonts",
						"Google Fonts library",
					),
					importedGroup: t(
						"settings.appearance.customFontActive",
						"Local custom font",
					),
				},
				installed,
				google: GOOGLE_FONTS,
				importedName: customFontName,
			}),
		[t, spicyLyricsDesign, installed, customFontName],
	);

	const matched = matchSavedFont(appFont, options);

	const handleFileImport = (event: React.ChangeEvent<HTMLInputElement>) => {
		const file = event.target.files?.[0];
		event.target.value = "";
		if (!file) return;
		const reader = new FileReader();
		const failed = () =>
			toast.error(
				t("settings.appearance.fontImportFailed", "Couldn't import that font"),
			);
		reader.onerror = failed;
		reader.onload = async () => {
			const fontName = getImportedFontName(file.name);
			if (typeof reader.result !== "string") return failed();
			try {
				await setImportedFont({ name: fontName, data: reader.result });
			} catch {
				failed();
				return;
			}
			setAppFont(fontStack(fontName));
			toast.success(
				t("settings.appearance.fontImportSuccess", "Font imported"),
			);
		};
		reader.readAsDataURL(file);
	};

	const actions = useMemo(() => {
		const list: SearchSelectAction[] = [
			{
				id: "import",
				label: t("settings.appearance.importFont", "Import font file"),
				icon: <ArrowUpload16Regular />,
				onSelect: () => fileInputRef.current?.click(),
			},
		];
		if (customFontName)
			list.push({
				id: "remove-import",
				label: t(
					"settings.appearance.fontPicker.removeImport",
					"Remove imported font",
				),
				icon: <Delete16Regular />,
				onSelect: () => {
					if (appFont === fontStack(customFontName))
						setAppFont(DEFAULT_APP_FONT);
					setImportedFont(null);
				},
			});
		return list;
	}, [t, customFontName, appFont, setAppFont, setImportedFont]);

	const customOption = useMemo(
		() =>
			(query: string): FontOption | undefined => {
				const stack = typedFontStack(query);
				if (!stack) return undefined;
				return {
					value: stack,
					label: t("settings.appearance.fontPicker.useTyped", {
						defaultValue: 'Use "{name}"',
						name: query.trim(),
					}),
					source: "installed",
					previewFamily: stack,
				};
			},
		[t],
	);

	const fontLabel = t("settings.appearance.font", "Application font");

	// The weight and style pickers explain themselves ("Regular, Bold"), so
	// they sit beside the font without labels of their own.
	return (
		<Flex gap="3" align="center" wrap="wrap">
			<Box flexGrow="1" minWidth="240px">
				<SearchSelect
					value={matched?.value ?? appFont}
					valueLabel={savedFontLabel(appFont)}
					options={options}
					onValueChange={setAppFont}
					renderLabel={renderFontLabel}
					customOption={customOption}
					actions={actions}
					label={fontLabel}
					placeholder={fontLabel}
					searchPlaceholder={t(
						"settings.appearance.fontPicker.search",
						"Search or type a font name...",
					)}
					emptyText={t(
						"settings.appearance.fontPicker.empty",
						"No fonts match",
					)}
				/>
				<input
					ref={fileInputRef}
					type="file"
					accept=".ttf,.otf,.woff,.woff2"
					hidden
					onChange={handleFileImport}
				/>
			</Box>
			<Flex gap="3" wrap="wrap">
				<OptionPicker
					variant="segmented"
					size="2"
					value={appFontWeight}
					onValueChange={setAppFontWeight}
					label={t("settings.appearance.fontWeight", "Font weight")}
					options={[
						{
							value: "400",
							label: t("settings.appearance.weight.regular", "Regular"),
						},
						{
							value: "700",
							label: t("settings.appearance.weight.bold", "Bold"),
						},
					]}
				/>
				<OptionPicker
					variant="segmented"
					size="2"
					value={appFontStyle}
					onValueChange={setAppFontStyle}
					label={t("settings.appearance.fontStyle", "Font style")}
					options={[
						{
							value: "normal",
							label: t("settings.appearance.style.normal", "Normal"),
						},
						{
							value: "italic",
							label: t("settings.appearance.style.italic", "Italic"),
						},
					]}
				/>
			</Flex>
		</Flex>
	);
};
