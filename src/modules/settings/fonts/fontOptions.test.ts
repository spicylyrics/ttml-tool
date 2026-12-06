import { describe, expect, it } from "vitest";
import { DEFAULT_APP_FONT } from "$/modules/settings/states/index.ts";
import { DEFAULT_FONTS } from "./catalog";
import {
	buildFontOptions,
	matchSavedFont,
	primaryFamily,
	savedFontLabel,
	typedFontStack,
} from "./fontOptions";

const labels = {
	defaultLabel: "Default",
	defaultHint: "Geist",
	defaultPreview: "Geist",
	sans: "System sans",
	serif: "System serif",
	mono: "System mono",
	standardGroup: "Standard",
	installedGroup: "Installed",
	googleGroup: "Google",
	importedGroup: "Imported",
};

const options = buildFontOptions({
	labels,
	installed: ["Arial", "Inter"],
	google: ["Inter", "Roboto"],
	importedName: "MyFont",
});

describe("buildFontOptions", () => {
	it("lists Default, the three stacks, the import, installed and library fonts in that order", () => {
		expect(options.map((option) => `${option.source}:${option.label}`)).toEqual(
			[
				"default:Default",
				"standard:System sans",
				"standard:System serif",
				"standard:System mono",
				"imported:MyFont",
				"installed:Arial",
				"installed:Inter",
				"google:Roboto",
			],
		);
	});

	it("saves Default as the default stack and the stacks as themselves", () => {
		expect(options[0].value).toBe(DEFAULT_APP_FONT);
		expect(options.slice(1, 4).map((option) => option.value)).toEqual(
			DEFAULT_FONTS.slice(1).map((font) => font.value),
		);
	});

	it("keeps one row per saved value", () => {
		const values = options.map((option) => option.value);
		expect(new Set(values).size).toBe(values.length);
	});

	it("marks library rows so they can load a preview", () => {
		const roboto = options.find((option) => option.label === "Roboto");
		expect(roboto?.googleName).toBe("Roboto");
		expect(roboto?.previewFamily).toBe('"Roboto", sans-serif');
	});
});

describe("matchSavedFont", () => {
	const match = (saved: string) => matchSavedFont(saved, options)?.label;

	it("matches every saved format", () => {
		expect(match('"Roboto", sans-serif')).toBe("Roboto");
		expect(match("Roboto")).toBe("Roboto");
		expect(match('"Roboto"')).toBe("Roboto");
		expect(match("'roboto', serif")).toBe("Roboto");
		expect(match(DEFAULT_APP_FONT)).toBe("Default");
		expect(match('"MyFont", sans-serif')).toBe("MyFont");
		expect(match(DEFAULT_FONTS[2].value)).toBe("System serif");
	});

	it("leaves unknown names and generic families unmatched", () => {
		expect(match('"Nope Sans", sans-serif')).toBeUndefined();
		expect(match("serif")).toBeUndefined();
		expect(match("")).toBeUndefined();
	});
});

describe("labels and typed names", () => {
	it("reads the first family of a stack", () => {
		expect(primaryFamily('"Nope Sans", sans-serif')).toBe("Nope Sans");
		expect(savedFontLabel("Comic Neue")).toBe("Comic Neue");
	});

	it("saves a typed name as a quoted stack with a fallback", () => {
		expect(typedFontStack("  Comic Neue ")).toBe('"Comic Neue", sans-serif');
		expect(typedFontStack('Bad"; }')).toBe('"Bad", sans-serif');
		expect(typedFontStack("   ")).toBeUndefined();
	});
});
