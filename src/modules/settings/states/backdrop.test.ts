import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";

vi.mock("$/modules/settings/modals/customBackground/storage", async () => {
	const { atom } = await import("jotai");
	return { customBackgroundImageAtom: atom<string | null>(null) };
});

const { customBackgroundImageAtom } = await import(
	"$/modules/settings/modals/customBackground/storage"
);
const { hasCustomBackgroundAtom } = await import("./backdrop");
const { backgroundModeAtom, selectedGradientAtom, useCustomGradientAtom } =
	await import("./index.ts");
const { backgroundGradients } = await import("./gradients");

describe("hasCustomBackgroundAtom", () => {
	it("counts no background in Image mode until an image is chosen", () => {
		const store = createStore();
		store.set(backgroundModeAtom, "image");
		store.set(selectedGradientAtom, backgroundGradients[0].id);
		expect(store.get(hasCustomBackgroundAtom)).toBe(false);
		store.set(customBackgroundImageAtom, "blob:image");
		expect(store.get(hasCustomBackgroundAtom)).toBe(true);
	});

	it("counts a selected or custom gradient in Gradient mode, not the image", () => {
		const store = createStore();
		store.set(customBackgroundImageAtom, "blob:image");
		store.set(backgroundModeAtom, "gradient");
		store.set(selectedGradientAtom, "missing");
		store.set(useCustomGradientAtom, false);
		expect(store.get(hasCustomBackgroundAtom)).toBe(false);
		store.set(selectedGradientAtom, backgroundGradients[0].id);
		expect(store.get(hasCustomBackgroundAtom)).toBe(true);
		store.set(selectedGradientAtom, "missing");
		store.set(useCustomGradientAtom, true);
		expect(store.get(hasCustomBackgroundAtom)).toBe(true);
	});

	it("counts nothing with no background mode", () => {
		const store = createStore();
		store.set(customBackgroundImageAtom, "blob:image");
		store.set(backgroundModeAtom, "none");
		expect(store.get(hasCustomBackgroundAtom)).toBe(false);
	});
});
