export function filterFonts(fonts: string[], query: string) {
	const search = query.toLowerCase();
	return fonts.filter((font) => font.toLowerCase().includes(search));
}
export function getImportedFontName(fileName: string) {
	const stem = fileName.split(".")[0];
	// A name with no Latin letters or digits (Japanese, say) keeps its own
	// letters, and one that is only symbols still has to import as something.
	return (
		stem.replace(/[^a-zA-Z0-9]/g, "") ||
		stem.replace(/[^\p{L}\p{N}]/gu, "") ||
		"ImportedFont"
	);
}
/** How a library or system pick is saved: quoted, with a generic fallback so a missing font never drops to the browser's serif. */
export function fontStack(name: string) {
	return `"${name}", sans-serif`;
}
