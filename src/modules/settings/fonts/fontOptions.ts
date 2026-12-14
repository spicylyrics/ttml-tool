import type { SearchSelectOption } from "$/components/SearchSelect";
import { DEFAULT_APP_FONT } from "$/modules/settings/states/index.ts";
import { DEFAULT_FONTS } from "./catalog";
import { fontStack } from "./fontHelpers";

export type FontSource =
	| "default"
	| "standard"
	| "installed"
	| "google"
	| "imported";

export interface FontOption extends SearchSelectOption {
	source: FontSource;
	/** CSS font-family the row is drawn in. */
	previewFamily: string;
	/** Library name, so the row can load a preview of itself. */
	googleName?: string;
}

export interface FontOptionLabels {
	defaultLabel: string;
	/** Which face Default currently is, such as "Geist" or "MiSans". */
	defaultHint: string;
	/** The family Default draws in right now. */
	defaultPreview: string;
	sans: string;
	serif: string;
	mono: string;
	standardGroup: string;
	installedGroup: string;
	googleGroup: string;
	importedGroup: string;
}

/** Every font the picker offers, in the order it lists them. Values are the saved stacks. */
export function buildFontOptions({
	labels,
	installed,
	google,
	importedName,
}: {
	labels: FontOptionLabels;
	installed: readonly string[];
	google: readonly string[];
	importedName: string | null;
}): FontOption[] {
	const [defaults, ...stacks] = DEFAULT_FONTS;
	const stackLabels = [labels.sans, labels.serif, labels.mono];
	const options: FontOption[] = [
		{
			value: defaults.value,
			label: labels.defaultLabel,
			hint: labels.defaultHint,
			source: "default",
			previewFamily: labels.defaultPreview,
		},
		...stacks.map((stack, index) => ({
			value: stack.value,
			label: stackLabels[index] ?? stack.label,
			group: labels.standardGroup,
			source: "standard" as const,
			previewFamily: stack.value,
		})),
	];
	if (importedName)
		options.push({
			value: fontStack(importedName),
			label: importedName,
			group: labels.importedGroup,
			source: "imported",
			previewFamily: fontStack(importedName),
		});
	// One row per saved value: an import or a library font can share a name with an installed one.
	const seen = new Set(options.map((option) => option.value));
	const fresh = (name: string) => {
		const value = fontStack(name);
		if (seen.has(value)) return false;
		seen.add(value);
		return true;
	};
	for (const name of installed.filter(fresh))
		options.push({
			value: fontStack(name),
			label: name,
			group: labels.installedGroup,
			source: "installed",
			previewFamily: fontStack(name),
		});
	for (const name of google.filter(fresh))
		options.push({
			value: fontStack(name),
			label: name,
			group: labels.googleGroup,
			source: "google",
			previewFamily: fontStack(name),
			googleName: name,
		});
	return options;
}

const GENERIC_FAMILIES = new Set([
	"serif",
	"sans-serif",
	"monospace",
	"cursive",
	"fantasy",
	"system-ui",
	"ui-serif",
	"ui-sans-serif",
	"ui-monospace",
]);

/** The first family a stack names, without quotes: `"Inter", sans-serif` gives `Inter`. */
export function primaryFamily(stack: string) {
	const first = stack.split(",")[0] ?? "";
	return first
		.trim()
		.replace(/^["']|["']$/g, "")
		.trim();
}

/**
 * The option a saved font stands for. Saved values come in a few shapes over
 * the app's history: the exact stack an option saves, a bare name (`Inter`),
 * or a quoted name with or without a fallback. Matching falls back to the
 * first family's name, so all of those land on the same row.
 */
export function matchSavedFont<T extends FontOption>(
	saved: string,
	options: readonly T[],
): T | undefined {
	const exact = options.find((option) => option.value === saved);
	if (exact) return exact;
	const name = primaryFamily(saved).toLowerCase();
	if (!name || GENERIC_FAMILIES.has(name)) return undefined;
	return options.find(
		(option) =>
			option.source !== "default" &&
			option.source !== "standard" &&
			option.label.toLowerCase() === name,
	);
}

/** What the field shows for a saved font no option matches. */
export function savedFontLabel(saved: string) {
	return primaryFamily(saved) || saved;
}

/** The stack a typed-in name saves as, or undefined when nothing usable was typed. */
export function typedFontStack(text: string) {
	const name = text.replace(/["';{}]/g, "").trim();
	return name ? fontStack(name) : undefined;
}

export function isDefaultFont(saved: string) {
	return saved === DEFAULT_APP_FONT;
}
