import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import type { AppearancePreset } from "$/modules/settings/states";
import {
	type AccentName,
	type AccentState,
	accentChoice,
	accentSwatches,
	accentUpdate,
} from "./accent-choice";
import {
	BUILT_IN_LOOKS,
	builtInLookSettings,
	findActiveLook,
	type LookState,
	matchesBuiltInLook,
	presetMatches,
	sameSettingValue,
} from "./appearance-looks";
import {
	applyAppearanceSlots,
	COLOR_SLOT_IDS,
	type ColorSlotId,
	defaultAppearanceSlots,
	readAppearanceSlots,
} from "./appearance-slots";

const spicy = BUILT_IN_LOOKS.find((look) => look.id === "spicy-lyrics");
const classic = BUILT_IN_LOOKS.find((look) => look.id === "classic");
if (!spicy || !classic) throw new Error("built-in looks missing");

const emptyColors = () =>
	Object.fromEntries(COLOR_SLOT_IDS.map((id) => [id, ""])) as Record<
		ColorSlotId,
		string
	>;

const lookState = (overrides: Partial<LookState> = {}): LookState => ({
	spicyLyricsDesign: true,
	legacyDarkTheme: false,
	colorSlots: emptyColors(),
	...overrides,
});

describe("built-in looks", () => {
	it("a fresh install is the Spicy Lyrics look and not Classic", () => {
		const fresh = readAppearanceSlots(createStore().get);
		const state = lookState({
			colorSlots: Object.fromEntries(
				COLOR_SLOT_IDS.map((id) => [id, fresh[id]]),
			) as Record<ColorSlotId, string>,
		});
		expect(matchesBuiltInLook(spicy, state)).toBe(true);
		expect(matchesBuiltInLook(classic, state)).toBe(false);
	});

	it("turning the design off is Classic", () => {
		expect(
			matchesBuiltInLook(classic, lookState({ spicyLyricsDesign: false })),
		).toBe(true);
	});

	it("a color override makes the look custom", () => {
		const colorSlots = { ...emptyColors(), [COLOR_SLOT_IDS[0]]: "#123456" };
		expect(matchesBuiltInLook(spicy, lookState({ colorSlots }))).toBe(false);
	});

	it("the classic dark palette only breaks Classic, since the design ignores it", () => {
		expect(
			matchesBuiltInLook(spicy, lookState({ legacyDarkTheme: true })),
		).toBe(true);
		expect(
			matchesBuiltInLook(
				classic,
				lookState({ spicyLyricsDesign: false, legacyDarkTheme: true }),
			),
		).toBe(false);
	});

	it("applying a look's settings makes it match and clears color overrides only", () => {
		const store = createStore();
		const slots = defaultAppearanceSlots();
		const firstColor = COLOR_SLOT_IDS[0];
		applyAppearanceSlots(
			{ ...slots, [firstColor]: "#abcdef", vChipPaddingV: 6 },
			store.set,
		);
		const settings = builtInLookSettings(classic);
		applyAppearanceSlots(settings, store.set);
		const after = readAppearanceSlots(store.get);
		expect(after[firstColor]).toBe("");
		// Sizes are not part of a look.
		expect(after.vChipPaddingV).toBe(6);
		expect(settings).toMatchObject({
			spicyLyricsDesign: false,
			legacyDarkTheme: false,
		});
		expect(builtInLookSettings(spicy)).not.toHaveProperty("legacyDarkTheme");
	});
});

describe("saved presets", () => {
	const current = {
		accentColor: "blue",
		useCustomAccent: false,
		customAccentColor: "#b19eef",
		glassBlur: 24,
		customGradientColors: ["#7028e4"],
		customGradientOpacity: 1,
		spicyLyricsDesign: true,
	} as AppearancePreset["settings"];

	it("matches when everything it saved still holds", () => {
		expect(presetMatches({ ...current }, current)).toBe(true);
	});

	it("stops matching when one saved field changed", () => {
		expect(presetMatches({ ...current, accentColor: "red" }, current)).toBe(
			false,
		);
		expect(
			presetMatches({ ...current, customGradientColors: ["#000000"] }, current),
		).toBe(false);
	});

	it("skips fields an older preset lacks and keys the app no longer has", () => {
		const old = {
			accentColor: "blue",
			vBackdrop: 30,
		} as unknown as AppearancePreset["settings"];
		expect(presetMatches(old, current)).toBe(true);
	});

	// Presets saved before the dead overrides and Legacy space labels left the
	// page still carry them; the live settings don't, so they're skipped.
	it("still marks a preset that saved settings the page no longer has", () => {
		const old = {
			...current,
			vSidebarBg: "#000000",
			vSidebarActive: "",
			vMenuHover: "",
			vDialogBg: "",
			vDialogBorder: "",
			legacySpaceLabels: true,
		} as AppearancePreset["settings"];
		expect(
			findActiveLook(
				lookState(),
				[{ id: "old", name: "Old", settings: old }],
				current,
			),
		).toEqual({ kind: "preset", id: "old" });
	});

	it("never matches a preset with nothing comparable", () => {
		expect(presetMatches({}, current)).toBe(false);
	});

	it("treats numbers stored as strings as equal", () => {
		expect(sameSettingValue("1", 1)).toBe(true);
		expect(sameSettingValue("", 0)).toBe(false);
		expect(sameSettingValue("#fff", "#fff")).toBe(true);
		expect(sameSettingValue([50, 50], [50, 50])).toBe(true);
		expect(sameSettingValue(true, "true")).toBe(false);
	});

	it("compares glass after the clamp loading applies", () => {
		expect(presetMatches({ glassBlur: 100 }, { glassBlur: 64 })).toBe(true);
	});

	it("marks one look: a matching preset beats a built-in, and Custom when nothing matches", () => {
		const presets: AppearancePreset[] = [
			{ id: "b", name: "Other", settings: { ...current, accentColor: "red" } },
			{ id: "a", name: "Mine", settings: { ...current } },
		];
		expect(findActiveLook(lookState(), presets, current)).toEqual({
			kind: "preset",
			id: "a",
		});
		expect(findActiveLook(lookState(), [presets[0]], current)).toEqual({
			kind: "builtIn",
			id: "spicy-lyrics",
		});
		const colorSlots = { ...emptyColors(), [COLOR_SLOT_IDS[0]]: "#123456" };
		expect(
			findActiveLook(lookState({ colorSlots }), [presets[0]], current),
		).toEqual({ kind: "custom" });
	});
});

describe("accent choice", () => {
	const hexes: Partial<Record<AccentName, string>> = {
		blue: "#0090ff",
		red: "#e5484d",
	};
	const swatchHex = (name: AccentName) => hexes[name] ?? null;
	const base: AccentState = {
		spicyLyricsDesign: true,
		accentColor: "red",
		useCustomAccent: false,
		customAccentColor: "#b19eef",
		useSystemAccent: false,
		systemAccentAvailable: false,
	};

	it("is the design's default under the design and the named accent without it", () => {
		expect(accentChoice(base, swatchHex)).toEqual({ kind: "default" });
		expect(
			accentChoice({ ...base, spicyLyricsDesign: false }, swatchHex),
		).toEqual({ kind: "named", name: "red" });
	});

	it("counts a custom hex equal to a swatch as that swatch", () => {
		expect(
			accentChoice(
				{ ...base, useCustomAccent: true, customAccentColor: "#0090FF" },
				swatchHex,
			),
		).toEqual({ kind: "named", name: "blue" });
		expect(
			accentChoice(
				{ ...base, useCustomAccent: true, customAccentColor: "#123456" },
				swatchHex,
			),
		).toEqual({ kind: "custom" });
	});

	it("follows the system only when the system reports an accent", () => {
		expect(accentChoice({ ...base, useSystemAccent: true }, swatchHex)).toEqual(
			{ kind: "default" },
		);
		expect(
			accentChoice(
				{ ...base, useSystemAccent: true, systemAccentAvailable: true },
				swatchHex,
			),
		).toEqual({ kind: "system" });
	});

	it("keeps an accent from the old grid visible", () => {
		expect(accentSwatches("jade")).toContain("jade");
		expect(accentSwatches("blue").filter((n) => n === "blue")).toHaveLength(1);
	});

	it("writes a swatch as a custom accent under the design and as the named accent without it", () => {
		const blue = { kind: "named", name: "blue" } as const;
		expect(accentUpdate(blue, true, swatchHex)).toEqual({
			useCustomAccent: true,
			customAccentColor: "#0090ff",
		});
		expect(accentUpdate(blue, false, swatchHex)).toEqual({
			accentColor: "blue",
			useCustomAccent: false,
			useSystemAccent: false,
		});
		expect(
			accentUpdate({ kind: "named", name: "teal" }, true, swatchHex),
		).toBeNull();
		expect(accentUpdate({ kind: "default" }, true, swatchHex)).toEqual({
			useCustomAccent: false,
			useSystemAccent: false,
		});
		expect(
			accentUpdate({ kind: "custom", hex: "#112233" }, true, swatchHex),
		).toEqual({ useCustomAccent: true, customAccentColor: "#112233" });
	});
});
