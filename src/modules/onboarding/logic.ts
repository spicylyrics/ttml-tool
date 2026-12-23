import type { TTMLLyric } from "$/types/ttml";

export type GuideStepId =
	| "audio"
	| "lyrics"
	| "review"
	| "sync"
	| "songwriters"
	| "export"
	| "test";

export const GUIDE_STEP_IDS: GuideStepId[] = [
	"audio",
	"lyrics",
	"review",
	"sync",
	"songwriters",
	"export",
	"test",
];

const DOCS_BASE = "https://guides.spicylyrics.org/s/ttml";

/** Every page the app links to; "intro" is the guide's home, not a step. */
const GUIDE_ANCHORS: Record<GuideStepId | "intro", string> = {
	intro: "",
	audio: "/doc/1-import-the-song-iHfycCuOSU",
	lyrics: "/doc/2-import-the-lyrics-CK0YxRxPwp",
	review: "/doc/3-check-the-lyrics-ZHDMonddCz",
	sync: "/doc/4-sync-the-lyrics-MJsQ3M0dIS",
	songwriters: "/doc/5-add-the-songwriters-cP7OWZhyKd",
	export: "/doc/6-export-and-test-the-ttml-nzae0Py9JJ",
	test: "/doc/6-export-and-test-the-ttml-nzae0Py9JJ#h-run-a-local-test",
};

export const getGuideStepNumber = (step: number) => ({
	current: Math.min(Math.max(step, 0), GUIDE_STEP_IDS.length - 1) + 1,
	total: GUIDE_STEP_IDS.length,
});

export const getGuideProgress = (step: number) => {
	const { current, total } = getGuideStepNumber(step);
	return (current / total) * 100;
};

export const getGuideUrl = (id: GuideStepId | "intro") =>
	`${DOCS_BASE}${GUIDE_ANCHORS[id]}`;

export const hasImportedLyrics = (lyrics: TTMLLyric) =>
	lyrics.lyricLines.some((line) =>
		line.words.some((word) => word.word.trim().length > 0),
	);

export const hasNoEmptyLyricLines = (lyrics: TTMLLyric) =>
	hasImportedLyrics(lyrics) &&
	lyrics.lyricLines.every((line) =>
		line.words.some((word) => word.word.trim().length > 0),
	);

export const hasCompleteTiming = (lyrics: TTMLLyric) => {
	const applicableLines = lyrics.lyricLines.filter((line) => !line.ignoreSync);
	return (
		applicableLines.length > 0 &&
		applicableLines.every(
			(line) =>
				line.startTime >= 0 &&
				line.endTime > line.startTime &&
				(line.isLineSynced ||
					line.words
						.filter((word) => word.word.trim().length > 0)
						.every(
							(word) =>
								word.endTime > word.startTime &&
								word.startTime >= line.startTime &&
								word.endTime <= line.endTime,
						)),
		)
	);
};

export const getWordTimingProgress = (lyrics: TTMLLyric) => {
	let timed = 0;
	let total = 0;
	for (const line of lyrics.lyricLines) {
		if (line.ignoreSync) continue;
		const validLine = line.startTime >= 0 && line.endTime > line.startTime;
		for (const word of line.words) {
			if (!word.word.trim()) continue;
			total++;
			if (
				validLine &&
				(line.isLineSynced ||
					(word.endTime > word.startTime &&
						word.startTime >= line.startTime &&
						word.endTime <= line.endTime))
			)
				timed++;
		}
	}
	return { timed, total };
};

export const hasSongwriters = (lyrics: TTMLLyric) =>
	lyrics.metadata.some(
		(entry) =>
			entry.key === "songwriter" && entry.value.some((value) => value.trim()),
	);
