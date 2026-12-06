const GENERICS = ["monospace", "serif", "sans-serif"];
// Wide, narrow and CJK glyphs, so two fonts rarely add up to the same width.
const SAMPLE = "mmmmmmmmmmlliWi0123456789あ漢한";

/**
 * Whether a font is installed on this machine. A canvas can't say directly, so
 * it measures the same text with the font first and then with each generic
 * family alone: a missing font falls through to the generic and measures the
 * same, an installed one doesn't. Works the same in every webview.
 */
export function createInstalledFontCheck() {
	const context = document.createElement("canvas").getContext("2d");
	// Without a canvas there's nothing to measure, so show the font rather than hide it.
	if (!context) return () => true;
	const measure = (family: string) => {
		context.font = `72px ${family}`;
		return context.measureText(SAMPLE).width;
	};
	const baseline = GENERICS.map(measure);
	return (name: string) =>
		GENERICS.some(
			(generic, i) => measure(`"${name}", ${generic}`) !== baseline[i],
		);
}
