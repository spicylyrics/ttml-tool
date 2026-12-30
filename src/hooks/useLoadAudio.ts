import { useStore } from "jotai";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { audioEngine } from "$/modules/audio/audio-engine";
import { audioTracksAtom } from "$/modules/audio/states";
import { maybePromptCreateProject } from "$/modules/project/folder-project/project-create";
import { whichIsVocalsDialogAtom } from "$/states/dialogs";
import { isAbortError } from "$/utils/abort-error";
import { AUDIO_EXTENSIONS, AUDIO_FILE_FILTERS } from "$/utils/audio-formats";
import type { DialogPlace } from "$/utils/dialog-folders";
import {
	LYRICS_AND_AUDIO_FILTERS,
	openFileWithDialog,
} from "$/utils/fileDialog";
import { error as logError } from "$/utils/logging";
import {
	extensionOf,
	type PickedAudio,
	sortPickedFiles,
	stemOf,
} from "$/utils/picked-files";
import { loadAudioFile } from "./load-audio";
import { useOpenLyricFile } from "./useOpenLyricFile";

/** Audio buttons and file drops share validation, project state and errors. */
export function useLoadAudio() {
	const store = useStore();
	const { t } = useTranslation();
	const { openLyricFile } = useOpenLyricFile();
	const checkFormat = useCallback(
		(file: File, forceExt?: string) => {
			const ext = forceExt?.toLowerCase() ?? extensionOf(file);
			if (AUDIO_EXTENSIONS.has(ext)) return true;
			toast.error(
				t("error.unsupportedFileFormat", "Unsupported file format: {ext}", {
					ext,
				}),
			);
			return false;
		},
		[t],
	);
	/** Resolves to whether the file became the loaded song. */
	const openAudioFile = useCallback(
		async (file: File, forceExt?: string) => {
			if (!checkFormat(file, forceExt)) return false;
			try {
				const loaded = await loadAudioFile(store, file, (audio) =>
					audioEngine.loadMusic(audio),
				);
				if (loaded) maybePromptCreateProject(store);
				return loaded;
			} catch (error) {
				if (isAbortError(error)) return false;
				logError(`Failed to load audio: ${file.name}`, error);
				toast.error(t("error.openFileFailed", "Failed to open file"));
				return false;
			}
		},
		[store, t, checkFormat],
	);

	/** Loads the vocals of the loaded song. */
	const addVocals = useCallback(
		async (file: File) => {
			if (!checkFormat(file)) return;
			try {
				const { offBy } = await audioEngine.loadVocals(file);
				if (offBy)
					toast.warn(
						t(
							"audioPanel.trackLengthDiffers",
							"{name} isn't the same length as the song, so it may not line up.",
							{ name: file.name },
						),
					);
			} catch (error) {
				if (isAbortError(error)) return;
				logError(`Failed to load vocals: ${file.name}`, error);
				toast.error(
					t("audioPanel.trackLoadFailed", "Couldn't load {name}", {
						name: file.name,
					}),
				);
			}
		},
		[t, checkFormat],
	);

	/** Asks for one audio file to use as the song's vocals. */
	const pickVocals = useCallback(async () => {
		const song = store.get(audioTracksAtom).song?.file;
		try {
			const picked = await openFileWithDialog({
				filters: AUDIO_FILE_FILTERS,
				place: "loadAudio",
			});
			const file = Array.isArray(picked) ? picked[0] : picked;
			// Another song may have been loaded while the dialog was open.
			if (file && store.get(audioTracksAtom).song?.file === song)
				await addVocals(file);
		} catch (error) {
			logError("Failed to pick vocals", error);
			toast.error(t("error.openFileFailed", "Failed to open file"));
		}
	}, [store, t, addVocals]);

	const toastLeftOut = useCallback(
		(count: number) =>
			toast.info(
				t(
					"dialog.openFilesIgnored",
					"{count, plural, one {# file was left out} other {# files were left out}}: open one lyric file, one song and its vocals.",
					{ count },
				),
			),
		[t],
	);

	/**
	 * Opens an audio file that came alone while a song is loaded. It joins the
	 * song if its name says it is the vocals. Unnamed vocals are as long as the
	 * song, and another song hardly ever is, so only then is the user asked.
	 */
	const openLoneAudio = useCallback(
		async (file: File) => {
			const stem = stemOf(file.name);
			if (stem === "vocals") return addVocals(file);
			if (!stem) {
				try {
					if (await audioEngine.isAsLongAsSong(file)) {
						store.set(whichIsVocalsDialogAtom, {
							open: true,
							files: [file],
							onPick: (vocals) => void addVocals(vocals),
							onReplace: () => void openAudioFile(file),
						});
						return;
					}
				} catch (error) {
					// Something newer is loading. Other errors show up in the load below.
					if (isAbortError(error)) return;
				}
			}
			await openAudioFile(file);
		},
		[store, addVocals, openAudioFile],
	);

	/**
	 * Loads a song and the vocals that came with it. Vocals alone join the loaded
	 * song; with none loaded, or with lyrics opened alongside for a song of their
	 * own, another of the files stands in as the song. When the names don't say
	 * which file is which, nothing loads until the user has.
	 */
	const openAudio = useCallback(
		async (
			{ song, vocals, instrumental, unsure }: PickedAudio,
			withLyrics = false,
		) => {
			if (unsure) {
				const [first, second] = unsure;
				store.set(whichIsVocalsDialogAtom, {
					open: true,
					files: unsure,
					onPick: (picked) =>
						void openAudio({
							song: picked === first ? second : first,
							vocals: picked,
						}),
				});
				return;
			}
			if (!song && (withLyrics || !store.get(audioTracksAtom).song)) {
				song = instrumental ?? vocals;
				if (song === vocals) vocals = undefined;
			} else if (!song && instrumental) toastLeftOut(1);
			if (song && !(await openAudioFile(song))) return;
			if (vocals) await addVocals(vocals);
		},
		[store, openAudioFile, addVocals, toastLeftOut],
	);

	/**
	 * Opens what was picked or dropped: a lyric file, audio, or both. With both,
	 * the audio loads once the lyrics are open, so keeping unsaved changes
	 * cancels the lot. An audio file alone can be the loaded song's vocals,
	 * unless `asSong` says it was picked to be the song.
	 */
	const openPickedFiles = useCallback(
		(files: File[], asSong = false) => {
			const { lyric, audio, ignored } = sortPickedFiles(files);
			// An older question would be about a song that may be on its way out.
			if (audio)
				store.set(whichIsVocalsDialogAtom, (state) => ({
					...state,
					open: false,
				}));
			if (ignored > 0) toastLeftOut(ignored);
			if (lyric)
				openLyricFile(
					lyric,
					undefined,
					audio ? () => void openAudio(audio, true) : undefined,
				);
			else if (
				!asSong &&
				files.length === 1 &&
				audio?.song &&
				store.get(audioTracksAtom).song
			)
				void openLoneAudio(audio.song);
			else if (audio) void openAudio(audio);
		},
		[store, openLyricFile, openLoneAudio, openAudio, toastLeftOut],
	);

	/** Opens a file dialog that takes lyrics, audio or both. */
	const pickFiles = useCallback(
		async (place: DialogPlace) => {
			try {
				const picked = await openFileWithDialog({
					multiple: true,
					filters: LYRICS_AND_AUDIO_FILTERS,
					place,
				});
				if (!picked) return;
				openPickedFiles(
					Array.isArray(picked) ? picked : [picked],
					place === "loadAudio",
				);
			} catch (error) {
				logError("Failed to pick files", error);
				toast.error(t("error.openFileFailed", "Failed to open file"));
			}
		},
		[openPickedFiles, t],
	);

	const loadAudio = useCallback(() => pickFiles("loadAudio"), [pickFiles]);
	return {
		loadAudio,
		openAudioFile,
		openPickedFiles,
		pickFiles,
		pickVocals,
	};
}
