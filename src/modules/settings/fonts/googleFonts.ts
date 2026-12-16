import { GOOGLE_FONTS } from "./catalog";

const LIBRARY = new Set(GOOGLE_FONTS);
// Regular and bold, upright and italic. Google skips the styles a family lacks.
const AXES = "ital,wght@0,400;0,700;1,400;1,700";

/** The library font a saved stack points at, or undefined for any other stack (defaults, system fonts, imports). */
export function googleFontFromStack(stack: string) {
	const match = /^"([^"]+)", sans-serif$/.exec(stack);
	return match && LIBRARY.has(match[1]) ? match[1] : undefined;
}

export function googleFontHref(name: string, previewText?: string) {
	const family = encodeURIComponent(name).replace(/%20/g, "+");
	const text = previewText ? `&text=${encodeURIComponent(previewText)}` : "";
	return `https://fonts.googleapis.com/css2?family=${family}:${AXES}${text}&display=swap`;
}

function addStylesheet(id: string, href: string) {
	if (document.getElementById(id)) return;
	const link = document.createElement("link");
	link.id = id;
	link.rel = "stylesheet";
	link.href = href;
	document.head.appendChild(link);
}

/** Loads the whole font so the app can use it. */
export function loadGoogleFont(name: string) {
	addStylesheet(
		`google-font-${name.replace(/\s+/g, "-")}`,
		googleFontHref(name),
	);
}

/**
 * Loads just the letters of the font's own name, a few KB, so a card can show
 * itself in its font. It never goes in after the full font: a subset face
 * declared last would win for every character and blank the rest of the app.
 */
export function loadGoogleFontPreview(name: string) {
	const id = name.replace(/\s+/g, "-");
	if (document.getElementById(`google-font-${id}`)) return;
	addStylesheet(`google-font-preview-${id}`, googleFontHref(name, name));
}
