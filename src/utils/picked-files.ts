import { AUDIO_EXTENSIONS } from "./audio-formats";
import { LYRIC_FILE_EXTENSIONS } from "./lyric-formats";

export const extensionOf = (file: File) =>
	file.name.split(".").pop()?.toLowerCase() ?? "";

const marked = (words: string) =>
	new RegExp(`(^|[\\s_.()\\[\\]{}-])(${words})($|[\\s_.()\\[\\]{}-])`, "i");

// Instrumental first: "no vocals" is one.
const STEM_NAMES = [
	[
		"instrumental",
		marked(
			"instrumentals?|instrum|inst|karaoke|accompaniment|backing[ _-]?track|(no|off)[ _-]?vocals?",
		),
	],
	["vocals", marked("vocals?|vox|a[ _-]?cap+el+a")],
] as const;

/** The stem a file's name says it is, the way stem separators name them. */
export function stemOf(fileName: string) {
	const base = fileName.replace(/\.[^.]*$/, "");
	return STEM_NAMES.find(([, pattern]) => pattern.test(base))?.[0] ?? null;
}

export interface PickedAudio {
	/** Missing when no file can be told to be it. */
	song?: File;
	vocals?: File;
	/** Only to stand in for a missing song. */
	instrumental?: File;
	/** Two files, one of them maybe the vocals, whose names don't say which. */
	unsure?: [File, File];
}

/**
 * Splits picked or dropped files into one lyric file and the audio: a song and
 * its vocals, told apart by name. A single audio file is always the song, and
 * two whose names say nothing are left for the user to tell apart. A
 * file we can read as lyrics wins over other non-audio files, which only stand
 * in as the lyric file (to be refused with a message) when there is no real
 * one. Whatever has no place is counted as left out.
 */
export function sortPickedFiles(files: File[]): {
	lyric?: File;
	audio?: PickedAudio;
	ignored: number;
} {
	const notAudio = files.filter(
		(file) => !AUDIO_EXTENSIONS.has(extensionOf(file)),
	);
	const lyric =
		notAudio.find((file) => LYRIC_FILE_EXTENSIONS.has(extensionOf(file))) ??
		notAudio[0];
	const sounds = files.filter((file) =>
		AUDIO_EXTENSIONS.has(extensionOf(file)),
	);
	let audio: PickedAudio | undefined;
	if (sounds.length === 1) audio = { song: sounds[0] };
	else if (sounds.length > 1) {
		audio = {};
		for (const file of sounds) audio[stemOf(file.name) ?? "song"] ??= file;
		if (audio.song) delete audio.instrumental;
		const [first, second, ...more] = sounds.filter(
			(file) => !stemOf(file.name),
		);
		if (!audio.vocals && first && second && more.length === 0)
			audio = { unsure: [first, second] };
	}
	return {
		lyric,
		audio,
		ignored:
			files.length - (lyric ? 1 : 0) - Object.values(audio ?? {}).flat().length,
	};
}
