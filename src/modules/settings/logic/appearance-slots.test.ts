import { createStore } from "jotai";
import { describe, expect, it } from "vitest";
import en from "$/i18n/locales/en-US/translation.json";
import {
	applyAppearanceSlots,
	COLOR_SLOT_IDS,
	COLOR_SLOTS,
	defaultAppearanceSlots,
	NUMBER_SLOT_IDS,
	NUMBER_SLOTS,
	readAppearanceSlots,
	resetAppearanceSlots,
} from "./appearance-slots";

function lookup(key: string): unknown {
	return key
		.split(".")
		.reduce<unknown>(
			(node, part) =>
				node && typeof node === "object"
					? (node as Record<string, unknown>)[part]
					: undefined,
			en,
		);
}

describe("appearance slots", () => {
	it("default each number to what a fresh install has", () => {
		const store = createStore();
		for (const id of NUMBER_SLOT_IDS) {
			expect(NUMBER_SLOTS[id].defaultValue, id).toBe(
				store.get(NUMBER_SLOTS[id].atom),
			);
		}
	});

	it("reset to the fresh-install values, chip padding included", () => {
		const store = createStore();
		store.set(COLOR_SLOTS.vEditorBg.atom, "#123456");
		store.set(NUMBER_SLOTS.vChipPaddingV.atom, 4);
		store.set(NUMBER_SLOTS.vChipPaddingH.atom, 12);
		resetAppearanceSlots(store.set);
		const values = readAppearanceSlots(store.get);
		expect(values).toEqual(defaultAppearanceSlots());
		expect(values.vChipPaddingV).toBe(2);
		expect(values.vChipPaddingH).toBe(8);
		expect(values.vEditorBg).toBe("");
	});

	it("apply what a preset saved and keep what it predates", () => {
		const store = createStore();
		store.set(COLOR_SLOTS.vTitlebarBg.atom, "#111111");
		applyAppearanceSlots(
			{ vEditorBg: "#222222", vChipGap: "5", vShadow: 0, vRomanColor: null },
			store.set,
		);
		expect(store.get(COLOR_SLOTS.vEditorBg.atom)).toBe("#222222");
		expect(store.get(COLOR_SLOTS.vTitlebarBg.atom)).toBe("#111111");
		expect(store.get(COLOR_SLOTS.vRomanColor.atom)).toBe("");
		expect(store.get(NUMBER_SLOTS.vChipGap.atom)).toBe(5);
		expect(store.get(NUMBER_SLOTS.vShadow.atom)).toBe(0);
	});

	it("ignore numbers a preset saved as garbage", () => {
		const store = createStore();
		applyAppearanceSlots({ vChipRadius: "wide" }, store.set);
		expect(store.get(NUMBER_SLOTS.vChipRadius.atom)).toBe(8);
	});

	it("have a label in the English catalog", () => {
		for (const id of [...COLOR_SLOT_IDS, ...NUMBER_SLOT_IDS]) {
			const slot =
				id in COLOR_SLOTS
					? COLOR_SLOTS[id as keyof typeof COLOR_SLOTS]
					: NUMBER_SLOTS[id as keyof typeof NUMBER_SLOTS];
			expect(typeof lookup(slot.labelKey), slot.labelKey).toBe("string");
		}
	});

	it("leave out the overrides nothing reads, and skip them in old presets", () => {
		const unread = [
			"vSidebarBg",
			"vSidebarActive",
			"vMenuHover",
			"vDialogBg",
			"vDialogBorder",
		];
		for (const id of unread) expect(COLOR_SLOT_IDS).not.toContain(id);
		const store = createStore();
		const oldPreset: Record<string, unknown> = {
			vSidebarBg: "#000000",
			vDialogBg: "#111111",
			vEditorBg: "#222222",
		};
		applyAppearanceSlots(oldPreset, store.set);
		const values = readAppearanceSlots(store.get);
		expect(values.vEditorBg).toBe("#222222");
		expect(Object.keys(values)).not.toContain("vSidebarBg");
	});
});
