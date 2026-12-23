import { useStore } from "jotai";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { audioEngine } from "$/modules/audio/audio-engine";
import {
	type AudioTrackId,
	audioTracksAtom,
	EXTRA_TRACK_IDS,
} from "$/modules/audio/states";
import { maybePromptCreateProject } from "$/modules/project/folder-project/project-create";
import { AUDIO_EXTENSIONS, AUDIO_FILE_FILTERS } from "$/utils/audio-formats";
import type { DialogPlace } from "$/utils/dialog-folders";
import {
	LYRICS_AND_AUDIO_FILTERS,
	openFileWithDialog,
} from "$/utils/fileDialog";
import { error as logError } from "$/utils/logging";
import { extensionOf, sortPickedFiles } from "$/utils/picked-files";
import { loadAudioFile } from "./load-audio";
import { useOpenLyricFile } from "./useOpenLyricFile";

export type AudioTrackFiles = Record<AudioTrackId, File | null>;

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
				logError(`Failed to load audio: ${file.name}`, error);
				toast.error(t("error.openFileFailed", "Failed to open file"));
				return false;
			}
		},
		[store, t, checkFormat],
	);

	/** Asks for one audio file, for a slot in the multi-track dialog. */
	const pickTrackFile = useCallback(async () => {
		try {
			const picked = await openFileWithDialog({
				filters: AUDIO_FILE_FILTERS,
				place: "loadAudio",
			});
			const file = Array.isArray(picked) ? picked[0] : picked;
			return file && checkFormat(file) ? file : null;
		} catch (error) {
			logError("Failed to pick a track", error);
			toast.error(t("error.openFileFailed", "Failed to open file"));
			return null;
		}
	}, [checkFormat, t]);

	/**
	 * Loads a song with its vocals and instrumental. Files that are already
	 * loaded stay as they are, and an emptied slot is unloaded.
	 */
	const loadTracks = useCallback(
		async (files: AudioTrackFiles) => {
			const { song } = files;
			if (!song) return;
			if (
				store.get(audioTracksAtom).song?.file !== song &&
				!(await openAudioFile(song))
			)
				return;
			for (const track of EXTRA_TRACK_IDS) {
				const file = files[track];
				// The song was replaced while an earlier track was loading.
				if (store.get(audioTracksAtom).song?.file !== song) return;
				if (!file) {
					audioEngine.removeTrack(track);
					continue;
				}
				if (store.get(audioTracksAtom)[track]?.file === file) continue;
				try {
					const { matchesSong } = await audioEngine.loadTrack(track, file);
					if (!matchesSong)
						toast.warn(
							t(
								"audioPanel.trackLengthDiffers",
								"{name} isn't as long as the song, so it may not line up.",
								{ name: file.name },
							),
						);
				} catch (error) {
					if (error instanceof Error && error.name === "AbortError") return;
					logError(`Failed to load track: ${file.name}`, error);
					toast.error(
						t("audioPanel.trackLoadFailed", "Couldn't load {name}", {
							name: file.name,
						}),
					);
				}
			}
		},
		[store, t, openAudioFile],
	);

	/**
	 * Opens what was picked or dropped: one lyric file, one audio file, or one
	 * of each. With both, the audio loads once the lyrics are open, so keeping
	 * unsaved changes cancels the pair.
	 */
	const openPickedFiles = useCallback(
		(files: File[]) => {
			const { lyric, audio, ignored } = sortPickedFiles(files);
			if (ignored > 0)
				toast.info(
					t(
						"dialog.openFilesIgnored",
						"{count, plural, one {# file was left out} other {# files were left out}}: open one lyric file and one audio file at a time.",
						{ count: ignored },
					),
				);
			if (lyric)
				openLyricFile(
					lyric,
					undefined,
					audio ? () => void openAudioFile(audio) : undefined,
				);
			else if (audio) void openAudioFile(audio);
		},
		[openLyricFile, openAudioFile, t],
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
				openPickedFiles(Array.isArray(picked) ? picked : [picked]);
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
		pickTrackFile,
		loadTracks,
	};
}
