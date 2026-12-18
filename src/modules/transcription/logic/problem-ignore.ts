import type { TranscriptProblem } from "./transcript-checks";

/** A song keeps at most this many ignores; the oldest lapse first. */
export const MAX_IGNORED = 200;

/**
 * What an ignore is remembered by: the kind of problem and the text it is on,
 * not its row number, so it stays with the line when rows above it change.
 * Editing the line ends the ignore, since it is no longer the line you looked at.
 */
export const problemKey = (problem: TranscriptProblem) =>
	`${problem.kind}|${problem.text.trim()}`;

/** The problems still to show, and how many the ignores are hiding. */
export function withoutIgnored(
	problems: readonly TranscriptProblem[],
	ignored: readonly string[],
) {
	const hide = new Set(ignored);
	const shown = problems.filter((problem) => !hide.has(problemKey(problem)));
	return { shown, hidden: problems.length - shown.length };
}

/** The ignores with this problem added. */
export function ignoreProblem(
	ignored: readonly string[],
	problem: TranscriptProblem,
) {
	const key = problemKey(problem);
	return ignored.includes(key)
		? [...ignored]
		: [...ignored, key].slice(-MAX_IGNORED);
}
