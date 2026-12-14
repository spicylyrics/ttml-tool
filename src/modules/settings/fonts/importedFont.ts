import { openDB } from "idb";
import { atom } from "jotai";
import {
	customFontDataAtom,
	customFontNameAtom,
} from "$/modules/settings/states/index.ts";

// Font files are kept in IndexedDB: as a data URL, anything past about 4 MB
// doesn't fit in localStorage, which only holds the name of the current one.
const FONT_DB = "amll-imported-fonts";
const FONT_STORE = "fonts";
type FontRecord = { name: string; data: string };
let fontDb: ReturnType<typeof openDB> | undefined;
const openFontDb = () => {
	fontDb ??= openDB(FONT_DB, 1, {
		upgrade(db) {
			db.createObjectStore(FONT_STORE, { keyPath: "name" });
		},
	});
	return fontDb;
};

/** localStorage values are JSON strings; a hand-written backup may hold them raw. */
export const parseStoredString = (raw: string): string => {
	try {
		const value: unknown = JSON.parse(raw);
		return typeof value === "string" ? value : raw;
	} catch {
		return raw;
	}
};

export const writeImportedFont = async (name: string, data: string) => {
	const db = await openFontDb();
	await db.put(FONT_STORE, { name, data } satisfies FontRecord);
};

export const readImportedFont = async (
	name: string,
): Promise<string | null> => {
	try {
		const db = await openFontDb();
		const record = (await db.get(FONT_STORE, name)) as FontRecord | undefined;
		if (record?.data) return record.data;
	} catch {}
	return null;
};

/**
 * The font in use, with its data. Older versions kept the data in
 * localStorage, so that copy still counts until startup has moved it.
 */
export const readCurrentImportedFont = async () => {
	const rawName = localStorage.getItem("customFontName");
	if (!rawName || rawName === "null") return null;
	const name = parseStoredString(rawName);
	// Only present if something wrote it since startup last moved it, so it wins.
	const legacy = localStorage.getItem("customFontData");
	const data =
		legacy && legacy !== "null"
			? parseStoredString(legacy)
			: await readImportedFont(name);
	return data ? { name, data } : null;
};

export const customFontInitAtom = atom(null, async (_get, set) => {
	const font = await readCurrentImportedFont();
	if (!font) return;
	set(customFontDataAtom, font.data);
	if (localStorage.getItem("customFontData") === null) return;
	try {
		await writeImportedFont(font.name, font.data);
		localStorage.removeItem("customFontData");
	} catch {}
});

/**
 * Switches the imported font. With `data` it is stored first; without, the
 * stored copy of that name is used. Removing keeps the stored copies, which
 * saved themes may still name.
 */
export const setImportedFontAtom = atom(
	null,
	async (get, set, font: { name: string; data?: string | null } | null) => {
		if (!font) {
			set(customFontDataAtom, null);
			set(customFontNameAtom, null);
			return;
		}
		let data = font.data ?? null;
		if (data) await writeImportedFont(font.name, data);
		else if (font.name === get(customFontNameAtom)) return;
		else data = await readImportedFont(font.name);
		// A theme from another device can name a font this one doesn't have.
		if (!data) return;
		set(customFontDataAtom, data);
		set(customFontNameAtom, font.name);
	},
);
