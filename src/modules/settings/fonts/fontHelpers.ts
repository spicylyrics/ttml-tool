export function filterFonts(fonts: string[], query: string) {
	const search = query.toLowerCase();
	return fonts.filter((font) => font.toLowerCase().includes(search));
}
export function getImportedFontName(fileName: string) {
	return fileName.split(".")[0].replace(/[^a-zA-Z0-9]/g, "");
}
/** How a library or system pick is saved: quoted, with a generic fallback so a missing font never drops to the browser's serif. */
export function fontStack(name: string) {
	return `"${name}", sans-serif`;
}
