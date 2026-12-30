// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$/modules/audio/audio-engine", () => ({
	audioEngine: {
		loadMusic: vi.fn(async () => undefined),
		loadVocals: vi.fn(async () => ({ offBy: 0 })),
		isAsLongAsSong: vi.fn(async () => false),
	},
}));
vi.mock("$/modules/project/autosave/autosave", () => ({
	getProjectList: vi.fn(),
}));
vi.mock("$/modules/project/folder-project/project-create", () => ({
	maybePromptCreateProject: vi.fn(),
}));
vi.mock("$/utils/fileDialog", async (importOriginal) => ({
	...(await importOriginal<typeof import("$/utils/fileDialog")>()),
	openFileWithDialog: vi.fn(),
}));
vi.mock("$/utils/logging", () => ({ log: vi.fn(), error: vi.fn() }));
vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("react-toastify", () => ({
	toast: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
// Lyrics open through their own hook; here it only records what it got.
const { openLyricFile } = vi.hoisted(() => ({
	openLyricFile: vi.fn(
		(_file: File, _forceExt?: string, afterOpen?: () => void) => afterOpen?.(),
	),
}));
vi.mock("$/hooks/useOpenLyricFile", () => ({
	useOpenLyricFile: () => ({ openLyricFile }),
}));

import { toast } from "react-toastify";
import { audioEngine } from "$/modules/audio/audio-engine";
import { audioTracksAtom } from "$/modules/audio/states";
import { maybePromptCreateProject } from "$/modules/project/folder-project/project-create";
import {
	activeProjectDirAtom,
	pendingAudioFileAtom,
	pendingAudioPathAtom,
	projectAudioFileAtom,
} from "$/modules/project/folder-project/state";
import { whichIsVocalsDialogAtom } from "$/states/dialogs";
import {
	LYRICS_AND_AUDIO_FILTERS,
	openFileWithDialog,
} from "$/utils/fileDialog";
import { useLoadAudio } from "./useLoadAudio";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

describe("audio picker and window-drop entry points", () => {
	let root: Root;
	let store: ReturnType<typeof createStore>;
	let opener: ReturnType<typeof useLoadAudio>;

	beforeEach(async () => {
		vi.clearAllMocks();
		vi.mocked(openFileWithDialog).mockReset();
		store = createStore();
		root = createRoot(document.createElement("div"));
		function Harness() {
			opener = useLoadAudio();
			return null;
		}
		await act(async () => {
			root.render(
				<Provider store={store}>
					<Harness />
				</Provider>,
			);
		});
	});
	afterEach(async () => {
		await act(async () => root.unmount());
	});

	it("uses the common filters and leaves state alone when cancelled", async () => {
		vi.mocked(openFileWithDialog).mockResolvedValueOnce(null);
		await act(async () => opener.loadAudio());
		expect(openFileWithDialog).toHaveBeenCalledWith({
			multiple: true,
			filters: LYRICS_AND_AUDIO_FILTERS,
			place: "loadAudio",
		});
		expect(audioEngine.loadMusic).not.toHaveBeenCalled();
		expect(toast.error).not.toHaveBeenCalled();
	});

	it.each([
		"picker",
		"drop",
	])("loads uppercase AAC from %s with the same project and linked-path tracking", async (source) => {
		store.set(activeProjectDirAtom, "C:/Project");
		const file = Object.assign(new File([], "song.AAC"), {
			path: "C:/Music/song.AAC",
		});
		vi.mocked(openFileWithDialog).mockResolvedValueOnce(file);
		await act(async () => {
			if (source === "picker") await opener.loadAudio();
			else await opener.openAudioFile(file);
		});
		expect(audioEngine.loadMusic).toHaveBeenCalledWith(file);
		expect(store.get(projectAudioFileAtom)).toBe(file);
		expect(store.get(pendingAudioPathAtom)).toBe(file.path);
		expect(maybePromptCreateProject).toHaveBeenCalledOnce();
	});

	it("reports picker/read failures using the common error toast", async () => {
		vi.mocked(openFileWithDialog).mockRejectedValueOnce(
			new Error("read failed"),
		);
		await act(async () => opener.loadAudio());
		expect(toast.error).toHaveBeenCalledWith("error.openFileFailed");
		expect(audioEngine.loadMusic).not.toHaveBeenCalled();
	});

	it.each([
		"picker",
		"drop",
	])("reports decode failures from %s without offering to create a project", async (source) => {
		const file = new File([], "broken.mp3");
		vi.mocked(openFileWithDialog).mockResolvedValueOnce(file);
		vi.mocked(audioEngine.loadMusic).mockRejectedValueOnce(
			new Error("decode failed"),
		);
		await act(async () => {
			if (source === "picker") await opener.loadAudio();
			else await opener.openAudioFile(file);
		});
		expect(toast.error).toHaveBeenCalledWith("error.openFileFailed");
		expect(store.get(pendingAudioFileAtom)).toBeNull();
		expect(maybePromptCreateProject).not.toHaveBeenCalled();
	});

	it("says nothing when another song replaces one that is still loading", async () => {
		vi.mocked(audioEngine.loadMusic).mockRejectedValueOnce(
			new DOMException("Audio load replaced", "AbortError"),
		);
		let opened: boolean | undefined;
		await act(async () => {
			opened = await opener.openAudioFile(new File([], "first.mp3"));
		});
		expect(opened).toBe(false);
		expect(toast.error).not.toHaveBeenCalled();
		expect(store.get(pendingAudioFileAtom)).toBeNull();
	});

	it("opens a lyric file picked from Load audio as lyrics", async () => {
		const lyric = new File([], "song.ttml");
		vi.mocked(openFileWithDialog).mockResolvedValueOnce([lyric]);
		await act(async () => opener.loadAudio());
		expect(openLyricFile).toHaveBeenCalledWith(lyric, undefined, undefined);
		expect(audioEngine.loadMusic).not.toHaveBeenCalled();
		expect(toast.error).not.toHaveBeenCalled();
	});

	it("opens lyrics and audio picked together, lyrics first", async () => {
		const lyric = new File([], "song.lrc");
		const audio = new File([], "song.mp3");
		vi.mocked(openFileWithDialog).mockResolvedValueOnce([audio, lyric]);
		await act(async () => opener.loadAudio());
		expect(openLyricFile).toHaveBeenCalledOnce();
		expect(openLyricFile.mock.calls[0][0]).toBe(lyric);
		expect(audioEngine.loadMusic).toHaveBeenCalledWith(audio);
		expect(
			openLyricFile.mock.invocationCallOrder[0] <
				vi.mocked(audioEngine.loadMusic).mock.invocationCallOrder[0],
		).toBe(true);
	});

	it("says when extra files were left out", async () => {
		vi.mocked(openFileWithDialog).mockResolvedValueOnce([
			new File([], "a.mp3"),
			new File([], "b.mp3"),
			new File([], "c.mp3"),
		]);
		await act(async () => opener.loadAudio());
		expect(toast.info).toHaveBeenCalledWith("dialog.openFilesIgnored");
		expect(audioEngine.loadMusic).toHaveBeenCalledOnce();
	});

	describe("vocals", () => {
		const song = new File(["s"], "song.mp3");
		const vocals = new File(["v"], "song (Vocals).mp3");
		const instrumental = new File(["i"], "song (Instrumental).mp3");
		const setLoadedSong = (file: File) =>
			store.set(audioTracksAtom, {
				song: { file, buffer: {} as AudioBuffer },
			});
		const loadsAsSong = () =>
			vi.mocked(audioEngine.loadMusic).mockImplementationOnce(async (file) => {
				setLoadedSong(file as File);
				return {} as AudioBuffer;
			});
		const open = async (...files: File[]) => {
			await act(async () => opener.openPickedFiles(files));
		};

		it("loads the song first, then the vocals picked with it", async () => {
			loadsAsSong();
			await open(vocals, song);
			expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(song);
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
			expect(store.get(pendingAudioFileAtom)).toBe(song);
		});

		it("adds vocals to the loaded song without reloading it", async () => {
			setLoadedSong(song);
			await open(vocals, instrumental);
			expect(audioEngine.loadMusic).not.toHaveBeenCalled();
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
			expect(toast.info).toHaveBeenCalledWith("dialog.openFilesIgnored");
		});

		it("keeps a new song's stems off the loaded song when lyrics come with them", async () => {
			setLoadedSong(song);
			await open(new File([""], "next.ttml"), vocals, instrumental);
			expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(
				instrumental,
			);
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
			expect(toast.info).not.toHaveBeenCalled();
		});

		it.each([
			[0, 1],
			[1, 0],
		])("asks which of two unclear files is the vocals (%i)", async (v, s) => {
			const files = [new File(["1"], "1.mp3"), new File(["2"], "2.mp3")];
			await open(...files);
			expect(audioEngine.loadMusic).not.toHaveBeenCalled();
			expect(toast.info).not.toHaveBeenCalled();
			const question = store.get(whichIsVocalsDialogAtom);
			expect(question).toMatchObject({ open: true, files });

			loadsAsSong();
			await act(async () => question.onPick?.(files[v]));
			expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(files[s]);
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(files[v]);
		});

		describe("opened alone with a song loaded", () => {
			const unclear = new File(["u"], "track 2.wav");
			beforeEach(() => setLoadedSong(song));

			it("join the song when named", async () => {
				await open(vocals);
				expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
				expect(audioEngine.loadMusic).not.toHaveBeenCalled();
			});

			it("are asked about when only the length fits", async () => {
				vi.mocked(audioEngine.isAsLongAsSong).mockResolvedValue(true);
				await open(unclear);
				expect(audioEngine.loadMusic).not.toHaveBeenCalled();
				expect(audioEngine.loadVocals).not.toHaveBeenCalled();
				const question = store.get(whichIsVocalsDialogAtom);
				expect(question).toMatchObject({ open: true, files: [unclear] });

				await act(async () => question.onPick?.(unclear));
				expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(unclear);
				expect(audioEngine.loadMusic).not.toHaveBeenCalled();
				await act(async () => question.onReplace?.());
				expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(unclear);
				vi.mocked(audioEngine.isAsLongAsSong).mockResolvedValue(false);
			});

			it("give way to another song", async () => {
				await open(unclear);
				expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(unclear);
				expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);
			});

			it("give way to an instrumental without asking", async () => {
				await open(instrumental);
				expect(audioEngine.isAsLongAsSong).not.toHaveBeenCalled();
				expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(
					instrumental,
				);
			});

			it("load nothing when something newer took over", async () => {
				vi.mocked(audioEngine.isAsLongAsSong).mockRejectedValueOnce(
					new DOMException("", "AbortError"),
				);
				await open(unclear);
				expect(audioEngine.loadMusic).not.toHaveBeenCalled();
			});

			it("replace the song when picked as the song", async () => {
				vi.mocked(openFileWithDialog).mockResolvedValueOnce([vocals]);
				await act(async () => opener.loadAudio());
				expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(vocals);
				expect(audioEngine.loadVocals).not.toHaveBeenCalled();
			});
		});

		it("asks only once the lyrics opened alongside are open", async () => {
			openLyricFile.mockImplementationOnce(() => undefined);
			await open(
				new File([""], "next.ttml"),
				new File([], "1.mp3"),
				new File([], "2.mp3"),
			);
			expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);
			await act(async () => openLyricFile.mock.lastCall?.[2]?.());
			expect(store.get(whichIsVocalsDialogAtom).open).toBe(true);
		});

		it("has the instrumental stand in for a missing song", async () => {
			loadsAsSong();
			await open(vocals, instrumental);
			expect(audioEngine.loadMusic).toHaveBeenCalledExactlyOnceWith(
				instrumental,
			);
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
		});

		it("skips the vocals when the song fails to load", async () => {
			vi.mocked(audioEngine.loadMusic).mockRejectedValueOnce(
				new Error("decode failed"),
			);
			await open(song, vocals);
			expect(audioEngine.loadVocals).not.toHaveBeenCalled();
		});

		it("warns about a different length", async () => {
			setLoadedSong(song);
			vi.mocked(audioEngine.loadVocals).mockResolvedValueOnce({ offBy: -3 });
			vi.mocked(openFileWithDialog).mockResolvedValueOnce(vocals);
			await act(async () => opener.pickVocals());
			expect(audioEngine.loadVocals).toHaveBeenCalledExactlyOnceWith(vocals);
			expect(toast.warn).toHaveBeenCalledWith("audioPanel.trackLengthDiffers");
		});

		it("says when the vocals can't be read", async () => {
			setLoadedSong(song);
			vi.mocked(audioEngine.loadVocals).mockRejectedValueOnce(
				new Error("decode failed"),
			);
			vi.mocked(openFileWithDialog).mockResolvedValueOnce(vocals);
			await act(async () => opener.pickVocals());
			expect(toast.error).toHaveBeenCalledWith("audioPanel.trackLoadFailed");
		});

		it("drops a pick made for a song that has since changed", async () => {
			setLoadedSong(song);
			vi.mocked(openFileWithDialog).mockImplementationOnce(async () => {
				setLoadedSong(new File(["n"], "next.mp3"));
				return vocals;
			});
			await act(async () => opener.pickVocals());
			expect(audioEngine.loadVocals).not.toHaveBeenCalled();
		});

		it("refuses a file that isn't audio", async () => {
			setLoadedSong(song);
			vi.mocked(openFileWithDialog).mockResolvedValueOnce(
				new File([], "notes.txt"),
			);
			await act(async () => opener.pickVocals());
			expect(audioEngine.loadVocals).not.toHaveBeenCalled();
			expect(toast.error).toHaveBeenCalledWith("error.unsupportedFileFormat");
		});
	});
});
