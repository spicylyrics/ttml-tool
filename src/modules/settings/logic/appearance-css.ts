import type { AppearanceSlotValues } from "./appearance-slots";

export interface AppearanceCssInput {
	/** The generated accent scale, or null for the built-in accent. */
	customThemeStyles: Record<string, string> | null;
	customFontData: string | null;
	customFontName: string | null;
	/** The UI font, after the design swaps Geist in for the default. */
	uiFont: string;
	/** The saved font, which previews always use. */
	appFont: string;
	appFontWeight: string;
	appFontStyle: string;
	glassBlur: number;
	/** `backdrop-filter` for Radix panels, from {@link panelBackdropFilter}. */
	panelBackdrop: string;
	overrides: AppearanceSlotValues;
}

/**
 * Ends the template lines that are only indentation. Editors strip trailing
 * whitespace, and those lines are part of the output the golden test pins.
 */
const KEEP_INDENT = "";

export interface GlassInput {
	spicyLyricsDesign: boolean;
	/** A custom image or gradient is showing behind the app (or the window has no system backdrop). */
	hasBackground: boolean;
	liteEffects: boolean;
}

/**
 * Whether the glass blur setting changes anything. The design keeps panels
 * solid unless there is a custom background to see through, and lighter
 * effects drop backdrop filters everywhere.
 */
export function glassBlurApplies({
	spicyLyricsDesign,
	hasBackground,
	liteEffects,
}: GlassInput): boolean {
	if (liteEffects) return false;
	return !spicyLyricsDesign || hasBackground;
}

export function panelBackdropFilter(input: GlassInput, glassBlur: number) {
	return glassBlurApplies(input)
		? `blur(${glassBlur}px) saturate(160%)`
		: "none";
}

/**
 * The user's appearance settings as one stylesheet, injected by App.tsx after
 * every other stylesheet so the overrides win (see the specificity map in
 * spicy-lyrics-design.css). The whitespace is part of a golden test.
 */
export function buildAppearanceCss({
	customThemeStyles,
	customFontData,
	customFontName,
	uiFont,
	appFont,
	appFontWeight,
	appFontStyle,
	glassBlur,
	panelBackdrop,
	overrides: o,
}: AppearanceCssInput): string {
	let vars = "";
	if (customThemeStyles) {
		vars += Object.entries(customThemeStyles)
			.map(([k, v]) => `${k}: ${v} !important;`)
			.join("\n\t\t");
	}

	let customFontFace = "";
	if (customFontData && customFontName) {
		customFontFace = `
			@font-face {
				font-family: "${customFontName}";
				src: url("${customFontData}");
				font-weight: normal;
				font-style: normal;
			}
			`;
	}

	return `
		${customFontFace}
		:root {
			--default-font-family: ${uiFont} !important;
			--preview-font-family: ${appFont};
			--glass-blur: ${glassBlur}px !important;
			--backdrop-blur: ${glassBlur}px !important;
			--custom-backdrop-blur: ${glassBlur}px !important;
		}
		.radix-themes,
		.radix-themes:is(.dark, .dark-theme),
		.radix-themes:is(.light, .light-theme),
		.radix-themes:is(.dark, .dark-theme):not([data-legacy-dark-theme="true"]) {
			--default-font-family: ${uiFont} !important;
			--glass-blur: ${glassBlur}px !important;
			--backdrop-blur: ${glassBlur}px !important;
			--backdrop-filter-panel: ${panelBackdrop} !important;
			--custom-backdrop-blur: ${glassBlur}px !important;
			${o.advPrimaryText ? `--gray-12: ${o.advPrimaryText} !important;` : ""}
			${o.advSecondaryText ? `--gray-11: ${o.advSecondaryText} !important;` : ""}
			${o.advWaveformColor ? `--adv-waveform-color: ${o.advWaveformColor} !important;` : ""}
			${o.advWaveformProgress ? `--adv-waveform-progress: ${o.advWaveformProgress} !important;` : ""}
			${KEEP_INDENT}
			${o.vTitlebarBg ? `--titlebar-bg: ${o.vTitlebarBg} !important;` : ""}
			${o.vEditorBg ? `--editor-bg: ${o.vEditorBg} !important;` : ""}
			${o.vActiveLine ? `--active-line-bg: ${o.vActiveLine} !important;` : ""}
			${o.vLineHover ? `--line-hover-bg: ${o.vLineHover} !important;` : ""}
			${o.vSelection ? `--selection-color: ${o.vSelection} !important;` : ""}
			${KEEP_INDENT}
			--chip-radius: ${o.vChipRadius}px !important;
			--chip-gap: ${o.vChipGap}px !important;
			--chip-padding-v: ${o.vChipPaddingV}px !important;
			--chip-padding-h: ${o.vChipPaddingH}px !important;
			${KEEP_INDENT}
			${o.vRomanColor ? `--romanization-color: ${o.vRomanColor} !important;` : ""}
			${o.vTransColor ? `--translation-color: ${o.vTransColor} !important;` : ""}
			${KEEP_INDENT}
			${o.vAudioBarBg ? `--audio-bar-bg: ${o.vAudioBarBg} !important;` : ""}
			${o.vAudioBarText ? `--audio-bar-text: ${o.vAudioBarText} !important;` : ""}
			${KEEP_INDENT}
			${o.vScrollbar ? `--scrollbar-thumb-color: ${o.vScrollbar} !important;` : ""}
			${KEEP_INDENT}
			--global-radius: ${o.vGlobalRadius}px !important;
			--global-border-width: ${o.vGlobalBorderWidth}px !important;
			--shadow-intensity: ${o.vShadow} !important;
			--custom-backdrop-blur: ${glassBlur}px !important;

			--radius-factor: ${o.vGlobalRadius / 12} !important;

			/* Comprehensive Overrides */
			${o.vTitlebarBg ? `--color-panel-translucent: ${o.vTitlebarBg} !important;` : ""}
			${o.vEditorBg ? `--color-background: ${o.vEditorBg} !important;` : ""}
			${o.vSelection ? `--accent-a5: ${o.vSelection} !important;` : ""}
			${KEEP_INDENT}
			/* Shadow Scaling */
			--shadow-intensity: ${o.vShadow};
			--rt-shadow-color: rgba(0, 0, 0, calc(0.1 * var(--shadow-intensity)));
			--shadow-1: 0 1px 2px var(--rt-shadow-color);
			--shadow-2: 0 3px 6px var(--rt-shadow-color);
			--shadow-3: 0 10px 20px var(--rt-shadow-color);
			--shadow-4: 0 15px 30px var(--rt-shadow-color);
			--shadow-5: 0 20px 40px var(--rt-shadow-color);
			--shadow-6: 0 25px 50px var(--rt-shadow-color);

			font-family: var(--default-font-family);
			font-weight: ${appFontWeight} !important;
			font-style: ${appFontStyle} !important;
			${vars}
		}
		`;
}
