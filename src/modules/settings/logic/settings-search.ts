import { foldSearchText } from "$/utils/text";

export const settingsSearchKeywords: Record<string, string> = {
	common:
		"interface language privacy display discord presence compact background vocals sync",
	editing:
		"edit mode ribbon advanced controls translation romanization per word line field legacy space labels spaces compact cells",
	syncing:
		"sync timing timestamp judgment keybinding trigger offset commit smart last word upcoming highlight threshold color wrap scroll focus spectrogram hover tab position glow manual double click background line touch panel skip separate pass inline sync with main skip while syncing background vocals romanization",
	preview:
		"preview fps vsync fade rendering romanization translation simple lyrics background instant auto scroll",
	files:
		"import export cleanup normalize apostrophes cyrillic folder project storage preview files consecutive standalone background vocals",
	backup:
		"autosave interval snapshots history backup restore export import storage",
	audio:
		"music volume playback speed equalizer gain preset mp3 flac conversion spectrogram palette frequency",
	keybinding:
		"keyboard keys shortcut controls new open save undo redo select delete mode sync playback seek volume segment audition",
	appearance:
		"look looks theme preset saved rename custom accent system color swatch hex background blur radius glass intensity image picture wallpaper opacity mask brightness gradient font typeface installed google import weight bold italic interface scale size reset fine-tune fine tune layout titlebar editor chip spacing padding radius border romanization translation scrollbar shadow selection waveform audio bar logo spicy lyrics design dark lavender geist classic visual effects lighter performance smooth lag linux",
	changelog: "changelog release notes what's new changed fixed history",
	about: "version update credits license",
};

export function matchesSettingsSearch(text: string, query: string): boolean {
	const tokens = foldSearchText(query).trim().split(/\s+/).filter(Boolean);
	const normalizedText = foldSearchText(text);
	return tokens.every((token) => normalizedText.includes(token));
}

/**
 * A page matches on its sidebar label, its English keywords, or the text it
 * renders (labels and descriptions in the current language). The keywords
 * stay as a fallback for rows a page only renders in some modes.
 */
export function matchesSettingsPage(
	page: { label: string; keywords: string; text?: string },
	query: string,
): boolean {
	return (
		matchesSettingsSearch(`${page.label} ${page.keywords}`, query) ||
		(page.text !== undefined && matchesSettingsSearch(page.text, query))
	);
}
