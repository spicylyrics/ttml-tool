import { describe, expect, it } from "vitest";
import {
	type AppearanceCssInput,
	buildAppearanceCss,
	glassBlurApplies,
	panelBackdropFilter,
} from "./appearance-css";
import { defaultAppearanceSlots } from "./appearance-slots";

const DEFAULT_FONT =
	'"MiSans", Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

const defaults: AppearanceCssInput = {
	customThemeStyles: null,
	customFontData: null,
	customFontName: null,
	uiFont: DEFAULT_FONT,
	appFont: DEFAULT_FONT,
	appFontWeight: "400",
	appFontStyle: "normal",
	glassBlur: 24,
	panelBackdrop: "none",
	overrides: defaultAppearanceSlots(),
};

// Every override set, a custom font and a custom accent: each branch of the
// template is taken. When this was extracted from App.tsx, its output was
// compared byte for byte with the CSS the app injected before, in states that
// together set every override.
const everything: AppearanceCssInput = {
	customThemeStyles: {
		"--accent-9": "hsla(165, 67%, 45%, 1)",
		"--accent-a5": "hsla(165, 67%, 16%, 0.3)",
	},
	customFontData: "data:font/ttf;base64,AAAA",
	customFontName: "MyFont",
	uiFont: '"Lora", sans-serif',
	appFont: '"Lora", sans-serif',
	appFontWeight: "700",
	appFontStyle: "italic",
	glassBlur: 40,
	panelBackdrop: "blur(40px) saturate(160%)",
	overrides: {
		advPrimaryText: "#ffeedd",
		advSecondaryText: "#ddeeff",
		vEditorBg: "#202020",
		vActiveLine: "#777777",
		vLineHover: "#888888",
		vSelection: "#303030",
		vRomanColor: "#abcdef",
		vTransColor: "#fedcba",
		vGeniusHeaderColor: "#a1a1a1",
		vAudioBarBg: "#111111",
		vAudioBarText: "#eeeeee",
		advWaveformColor: "#123456",
		advWaveformProgress: "#654321",
		vTitlebarBg: "#101010",
		vScrollbar: "#707070",
		vChipRadius: 3,
		vChipGap: 5,
		vChipPaddingV: 6,
		vChipPaddingH: 10,
		vGlobalRadius: 6,
		vGlobalBorderWidth: 2,
		vShadow: 2,
	},
};

describe("buildAppearanceCss", () => {
	it("keeps the stylesheet for default settings byte for byte", () => {
		expect(buildAppearanceCss(defaults)).toMatchSnapshot();
	});

	it("keeps the stylesheet with every override set byte for byte", () => {
		expect(buildAppearanceCss(everything)).toMatchSnapshot();
	});

	it("keeps the indentation-only lines", () => {
		// Unset colors leave an indented blank line each: 11 before the chip sizes.
		expect(buildAppearanceCss(defaults)).toContain(
			`!important;${"\n\t\t\t".repeat(12)}--chip-radius: 8px`,
		);
	});

	it("leaves unset colors out and scales the radius factor", () => {
		const css = buildAppearanceCss(defaults);
		expect(css).not.toContain("--gray-12:");
		expect(css).not.toContain("@font-face");
		expect(css).toContain("--radius-factor: 1 !important;");
		expect(buildAppearanceCss(everything)).toContain(
			"--radius-factor: 0.5 !important;",
		);
	});
});

describe("glassBlurApplies", () => {
	it.each([
		[true, false, false, false],
		[true, true, false, true],
		[false, false, false, true],
		[false, true, false, true],
		[true, true, true, false],
		[false, false, true, false],
	])("design %s, background %s, lite %s: %s", (design, background, lite, expected) => {
		expect(
			glassBlurApplies({
				spicyLyricsDesign: design,
				hasBackground: background,
				liteEffects: lite,
			}),
		).toBe(expected);
	});

	it("blurs panels only where glass applies", () => {
		const off = {
			spicyLyricsDesign: true,
			hasBackground: false,
			liteEffects: false,
		};
		const on = {
			spicyLyricsDesign: false,
			hasBackground: false,
			liteEffects: false,
		};
		expect(panelBackdropFilter(off, 30)).toBe("none");
		expect(panelBackdropFilter(on, 30)).toBe("blur(30px) saturate(160%)");
	});
});
