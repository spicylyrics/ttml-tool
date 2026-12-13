import { createStore } from "jotai";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fonts = vi.hoisted(
	() => new Map<string, { name: string; data: string }>(),
);
vi.mock("idb", () => ({
	openDB: vi.fn(async () => ({
		get: async (_store: string, name: string) => fonts.get(name),
		put: async (_store: string, record: { name: string; data: string }) =>
			fonts.set(record.name, record),
	})),
}));

const values = new Map<string, string>();

beforeEach(() => {
	vi.resetModules();
	fonts.clear();
	values.clear();
	const storage = {
		getItem: (key: string) => values.get(key) ?? null,
		// Small on purpose: a font file must never need to fit in here.
		setItem: (key: string, value: string) => {
			if (value.length > 100) throw new Error("QuotaExceededError");
			values.set(key, value);
		},
		removeItem: (key: string) => values.delete(key),
	};
	vi.stubGlobal("localStorage", storage);
	vi.stubGlobal("window", { localStorage: storage });
});

const load = async () => ({
	...(await import("./importedFont")),
	...(await import("$/modules/settings/states/index.ts")),
});

const BIG = `data:font/ttf;base64,${"A".repeat(1000)}`;

describe("imported fonts", () => {
	it("imports a font too big for localStorage", async () => {
		const { setImportedFontAtom, customFontDataAtom, customFontNameAtom } =
			await load();
		const store = createStore();
		await store.set(setImportedFontAtom, { name: "SFPro", data: BIG });
		expect(store.get(customFontDataAtom)).toBe(BIG);
		expect(store.get(customFontNameAtom)).toBe("SFPro");
		expect(fonts.get("SFPro")?.data).toBe(BIG);
	});

	it("finds a stored font again by name, as a saved theme does", async () => {
		const { setImportedFontAtom, customFontDataAtom } = await load();
		const store = createStore();
		await store.set(setImportedFontAtom, { name: "SFPro", data: BIG });
		await store.set(setImportedFontAtom, null);
		expect(store.get(customFontDataAtom)).toBeNull();
		await store.set(setImportedFontAtom, { name: "SFPro" });
		expect(store.get(customFontDataAtom)).toBe(BIG);
	});

	it("keeps the current font when a theme names one that isn't here", async () => {
		const { setImportedFontAtom, customFontNameAtom } = await load();
		const store = createStore();
		await store.set(setImportedFontAtom, { name: "SFPro", data: BIG });
		await store.set(setImportedFontAtom, { name: "Missing" });
		expect(store.get(customFontNameAtom)).toBe("SFPro");
	});

	it("moves a font saved by an older version out of localStorage", async () => {
		values.set("customFontName", JSON.stringify("Old"));
		values.set("customFontData", JSON.stringify("data:font/ttf;base64,AAAA"));
		const { customFontInitAtom, customFontDataAtom } = await load();
		const store = createStore();
		await store.set(customFontInitAtom);
		expect(store.get(customFontDataAtom)).toBe("data:font/ttf;base64,AAAA");
		expect(fonts.get("Old")?.data).toBe("data:font/ttf;base64,AAAA");
		expect(values.has("customFontData")).toBe(false);
	});
});
