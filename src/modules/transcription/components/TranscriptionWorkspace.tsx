import { isolateHistory } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import {
	ArrowDownloadRegular,
	CheckmarkCircleRegular,
	CopyRegular,
	SendRegular,
	TranslateRegular,
} from "@fluentui/react-icons";
import { Badge, Button, Flex, Kbd, Popover, Text } from "@radix-ui/themes";
import { atom, useAtomValue, useSetAtom, useStore } from "jotai";
import {
	type KeyboardEvent,
	memo,
	useCallback,
	useDeferredValue,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { ActionTooltip } from "$/components/ActionTooltip";
import {
	LyricMarkupEditor,
	type LyricMarkupTool,
} from "$/components/LyricMarkupEditor";
import { PLAIN_TEXT_MARKUP } from "$/components/LyricMarkupEditor/plain-text-format";
import { lineChanges } from "$/components/LyricMarkupEditor/text-changes";
import { OptionPicker } from "$/components/OptionPicker";
import { useLoadAudio } from "$/hooks/useLoadAudio";
import { usePlaybackActions } from "$/modules/audio/hooks/usePlaybackActions";
import {
	audioTracksAtom,
	loadedAudioAtom,
	seekStepAtom,
} from "$/modules/audio/states";
import { commandPaletteOpenAtom } from "$/modules/command-palette/states";
import { keyBindingListAtom } from "$/modules/keyboard/binding-list";
import {
	cmdOpenCommandPalette,
	cmdOpenCommandPaletteAlternate,
	cmdTranscribeAlsoSingers,
	cmdTranscribeBold,
	cmdTranscribeCopy,
	cmdTranscribeFaster,
	cmdTranscribeItalic,
	cmdTranscribePasteSection,
	cmdTranscribePlayPause,
	cmdTranscribePull,
	cmdTranscribeResetSpeed,
	cmdTranscribeRomanize,
	cmdTranscribeSeekBackward,
	cmdTranscribeSeekForward,
	cmdTranscribeSingers,
	cmdTranscribeSlower,
	cmdTranscribeToggleVocals,
	cmdTranscribeVolumeDown,
	cmdTranscribeVolumeUp,
} from "$/modules/keyboard/commands";
import { doublePressAtom } from "$/modules/keyboard/states";
import type { KeyBindingCommand } from "$/modules/keyboard/types";
import { openImportWithTextAtom } from "$/modules/lyrics-import/states";
import {
	LYRICS_TEXT_STYLES,
	lyricsToText,
} from "$/modules/project/logic/lyrics-text";
import { loadedAudioSongAtom } from "$/modules/project/song-metadata-state";
import { lyricLinesAtom } from "$/states/main";
import {
	DOUBLE_PRESS_WINDOW_MS,
	formatKeyBindingsAsArray,
	registerKeyBindingAtom,
} from "$/utils/keybindings";
import { error } from "$/utils/logging";
import {
	hasLyricsToPullAtom,
	hasOriginalTextAtom,
	hasTranscriptTextAtom,
	singerCountAtom,
	transcriptViewAtom,
} from "../command-state";
import { guideLines } from "../logic/guide-lines";
import {
	followOriginal,
	originalRows,
	originalSelection,
	pullHeaders,
	sectionRows,
	syncParallel,
} from "../logic/parallel";
import { ignoreProblem, withoutIgnored } from "../logic/problem-ignore";
import { romanizeEmptyRows, songLanguage } from "../logic/romanize";
import { anchorOf, rowAt, type ScrollAnchor } from "../logic/scroll-anchor";
import { sectionOffer, takeOffer } from "../logic/section-offer";
import { textForImport } from "../logic/send-text";
import {
	assignSinger,
	discoverSingers,
	isCombo,
	makePlain,
	sectionVoices,
} from "../logic/singers";
import {
	findProblems,
	fixProblem,
	type ProblemKind,
	type TranscriptProblem,
} from "../logic/transcript-checks";
import {
	type MarkClasses,
	setProblemMarks,
	transcriptMarks,
} from "../logic/transcript-marks";
import {
	openDoc,
	type Singer,
	type TranscriptDoc,
	type TranscriptSong,
	type TranscriptView,
	transcriptSong,
	writeDoc,
} from "../logic/transcript-store";
import { typingShortcut } from "../logic/transcription-keys";
import { BOLD, ITALIC, toggleVoice } from "../logic/voice-tags";
import { InfoTip } from "./InfoTip";
import { Singers } from "./Singers";
import styles from "./TranscriptionWorkspace.module.css";

const NO_IGNORED: readonly string[] = [];

const MARK_CLASSES: MarkClasses = {
	bracket: styles.bracket,
	type: styles.type,
	tag: styles.tag,
	italic: styles.italic,
	bold: styles.bold,
	boldItalic: styles.boldItalic,
	tint: styles.tint,
	name: styles.nameTint,
	problem: styles.wrongText,
	hues: [
		styles.hue0,
		styles.hue1,
		styles.hue2,
		styles.hue3,
		styles.hue4,
		styles.hue5,
	],
};

/** Every shortcut the text box answers to, the command palette's included. */
const TYPING_COMMANDS = [
	cmdTranscribePlayPause,
	cmdTranscribeSeekBackward,
	cmdTranscribeSeekForward,
	cmdTranscribeSlower,
	cmdTranscribeFaster,
	cmdTranscribeResetSpeed,
	cmdTranscribeVolumeDown,
	cmdTranscribeVolumeUp,
	cmdTranscribeToggleVocals,
	cmdTranscribeBold,
	cmdTranscribeItalic,
	...cmdTranscribeSingers,
	...cmdTranscribeAlsoSingers,
	cmdTranscribePasteSection,
	cmdTranscribePull,
	cmdTranscribeRomanize,
	cmdTranscribeCopy,
	cmdOpenCommandPalette,
	cmdOpenCommandPaletteAlternate,
];

/** Frames a text opened for the first time stays out of sight, to be measured. */
const SETTLE_FRAMES = 4;

/** The row of a text an offset lies in. */
const rowOfOffset = (text: string, offset: number) =>
	text.slice(0, offset).split("\n").length - 1;

const VIEWS: readonly TranscriptView[] = [
	"original",
	"romanization",
	"translation",
];

const bindingsAtom = atom(
	(get) =>
		new Map(
			TYPING_COMMANDS.map((command) => [
				command.id,
				get(keyBindingListAtom(command)),
			]),
		),
);

type Run = (press: { repeat?: boolean; triggerTime: number }) => void;

/** Lets the command palette run an action; no global key is bound. */
function PaletteRunnable({
	command,
	run,
}: {
	command: KeyBindingCommand;
	run: Run;
}) {
	useEffect(
		() => registerKeyBindingAtom(command.atom, [], run),
		[command, run],
	);
	return null;
}

/**
 * A plain-text document of its own, written while the song plays. It is saved
 * per song and never goes into the TTML.
 */
export const TranscriptionWorkspace = memo(() => {
	const audio = useAtomValue(loadedAudioAtom);
	const loaded = useAtomValue(loadedAudioSongAtom);
	const song = transcriptSong(
		audio,
		loaded?.audio === audio ? loaded.song : null,
	);
	// A new song gets a new editor, so undo never brings back another one's text.
	return <Transcript key={song?.id ?? ""} song={song} />;
});

function Transcript({ song }: { song: TranscriptSong | undefined }) {
	const { t } = useTranslation();
	const store = useStore();
	const audio = useAtomValue(loadedAudioAtom);
	const hasLyrics = useAtomValue(hasLyricsToPullAtom);
	const [doc, setDoc] = useState(() => openDoc(localStorage, song?.id));
	// Read by saves, which can come twice before the next render.
	const docRef = useRef(doc);
	const { singers } = doc;
	const [view, setView] = useState<TranscriptView>("original");
	const isOriginal = view === "original";
	const text = isOriginal ? doc.original : (doc[view]?.text ?? "");
	const hasText = !!text.trim();
	const setHasText = useSetAtom(hasTranscriptTextAtom);
	useEffect(() => setHasText(hasText), [hasText, setHasText]);
	const hasOriginal = !!doc.original.trim();
	const setHasOriginal = useSetAtom(hasOriginalTextAtom);
	useEffect(() => setHasOriginal(hasOriginal), [hasOriginal, setHasOriginal]);
	const setViewAtom = useSetAtom(transcriptViewAtom);
	useEffect(() => setViewAtom(view), [view, setViewAtom]);
	const setSingerCount = useSetAtom(singerCountAtom);
	useEffect(
		() => setSingerCount(singers.length),
		[singers.length, setSingerCount],
	);
	const [saveFailed, setSaveFailed] = useState(false);
	const editorRef = useRef<HTMLDivElement>(null);

	const save = useCallback(
		(patch: Partial<TranscriptDoc>) => {
			const next = { ...docRef.current, ...patch };
			docRef.current = next;
			setDoc(next);
			setSaveFailed(!writeDoc(localStorage, song?.id, next));
		},
		[song?.id],
	);

	// Singers the headers already name (imported lyrics, a pasted song) join
	// the list. A name is added when it first shows up, so removing one from
	// the list isn't undone while its header is still there.
	const named = useRef(new Set<string>());
	const romanText = doc.romanization?.text;
	const translationText = doc.translation?.text;
	const loaded = useRef(false);
	useEffect(() => {
		const read = () => {
			const { singers: stored } = docRef.current;
			const every = stored.map((singer) => singer.name);
			// "A & B" next to A and B is a group that sings together, not a
			// singer, even when an earlier read kept it as one.
			const now = stored.filter((singer) => !isCombo(singer.name, every));
			const found = discoverSingers(
				doc.original,
				[romanText ?? "", translationText ?? ""],
				now.flatMap((singer) => [singer.name, singer.roman]).filter(Boolean),
			);
			const fresh = found.filter((singer) => !named.current.has(singer.name));
			named.current = new Set(found.map((singer) => singer.name));
			const next = [...now];
			let changed = now.length !== stored.length;
			for (const singer of found) {
				const own = next.findIndex(
					(item) => item.name === singer.name || item.roman === singer.name,
				);
				if (own >= 0) {
					if (!next[own].roman && singer.roman) {
						next[own] = { ...next[own], roman: singer.roman };
						changed = true;
					}
				} else if (fresh.includes(singer)) {
					next.push(singer);
					changed = true;
				}
			}
			if (changed) save({ singers: next });
		};
		// Opening a song reads at once; typing a header waits until it rests,
		// so half a name isn't taken for a singer.
		if (!loaded.current) {
			loaded.current = true;
			read();
			return;
		}
		const timer = setTimeout(read, 700);
		return () => clearTimeout(timer);
	}, [doc.original, romanText, translationText, save]);
	const changeIn = useCallback(
		(target: TranscriptView) => (next: string) => {
			if (target === "original") return save({ original: next });
			const { original, [target]: saved } = docRef.current;
			save({ [target]: { base: saved?.base ?? original, text: next } });
		},
		[save],
	);
	const changes = useMemo(
		() => ({
			original: changeIn("original"),
			romanization: changeIn("romanization"),
			translation: changeIn("translation"),
		}),
		[changeIn],
	);
	const change = changes[view];
	// Each text keeps its editor once opened, and with it its undo history.
	const [opened, setOpened] = useState<ReadonlySet<TranscriptView>>(
		() => new Set<TranscriptView>(["original"]),
	);

	// The other text as it was when it was opened: a header that differs from
	// there was typed by hand since, and is taken over by the original.
	const entered = useRef("");
	// Where the text being left is scrolled to, for the one coming in to follow.
	const followScroll = useRef<ScrollAnchor | null>(null);

	// The other texts are brought up to date with the original on the way in.
	const show = useCallback(
		(next: TranscriptView) => {
			const shown = editorRef.current?.querySelector<HTMLElement>(
				"[data-shown] .cm-editor",
			);
			const leaving = shown ? EditorView.findFromDOM(shown) : null;
			if (leaving) {
				const { doc } = leaving.state;
				const top = leaving.lineBlockAtHeight(leaving.scrollDOM.scrollTop);
				followScroll.current = anchorOf(
					doc.toString(),
					doc.lineAt(top.from).number - 1,
				);
			}
			// A header changed in the romanization or the translation is changed in
			// the original too, and so reaches the other one.
			if (view !== "original") {
				const { original, singers, [view]: left } = docRef.current;
				const pulled = pullHeaders(
					original,
					left?.text ?? "",
					entered.current,
					singers,
				);
				if (pulled !== original) save({ original: pulled });
			}
			if (next !== "original") {
				const { original, singers, [next]: saved } = docRef.current;
				const synced = syncParallel(
					original,
					saved?.text ?? "",
					saved?.base ?? "",
					singers,
				);
				save({
					[next]: { text: synced, base: original || (saved?.base ?? "") },
				});
			}
			if (opened.has(next)) {
				setView(next);
				return;
			}
			// A text opened for the first time is laid out out of sight first, so it
			// can be put in place before it shows.
			setOpened((now) => new Set(now).add(next));
			setComing(next);
		},
		[save, opened, view],
	);

	useEffect(() => {
		entered.current =
			view === "original" ? "" : (docRef.current[view]?.text ?? "");
	}, [view]);

	const [coming, setComing] = useState<TranscriptView | null>(null);
	useEffect(() => {
		if (!coming) return;
		let frame = 0;
		let waited = 0;
		// The editor measures its lines over the next few frames.
		const wait = () => {
			if (++waited < SETTLE_FRAMES) {
				frame = requestAnimationFrame(wait);
				return;
			}
			setView(coming);
			setComing(null);
		};
		frame = requestAnimationFrame(wait);
		return () => cancelAnimationFrame(frame);
	}, [coming]);

	const [romanizing, setRomanizing] = useState(false);
	// A draft for the empty rows; what is already written stays.
	const romanize = useCallback(async () => {
		setRomanizing(true);
		try {
			const { romanizeSyllables } = await import(
				"$/modules/romanization/engines"
			);
			const { original, romanization } = docRef.current;
			const current = romanization?.text ?? "";
			const originals = originalRows(current, original);
			const filled = await romanizeEmptyRows(
				current,
				originals,
				songLanguage(original.split("\n")),
				async (run, language) =>
					(await romanizeSyllables([run], language))[0] ?? "",
			);
			const lines = new Map(
				[...filled].map(([row, line]) => [originals[row], line]),
			);
			// Rows typed or moved while this ran are left alone.
			const latest = docRef.current.romanization;
			if (!latest || !lines.size) {
				toast.info(
					t("transcription.views.nothingToRomanize", "Nothing to romanize."),
				);
				return;
			}
			const now = originalRows(latest.text, docRef.current.original);
			const rows = latest.text
				.split("\n")
				.map((row, i) => row || (lines.get(now[i]) ?? ""));
			save({ romanization: { ...latest, text: rows.join("\n") } });
		} catch (e) {
			error("Failed to romanize the transcript", e);
			toast.error(
				t("transcription.views.romanizeFailed", "Couldn't romanize the text."),
			);
		} finally {
			setRomanizing(false);
		}
	}, [save, t]);

	const titleSong = useMemo(
		() =>
			song?.title && song.artist
				? { title: song.title, artist: song.artist }
				: undefined,
		[song?.title, song?.artist],
	);
	const deferredText = useDeferredValue(text);
	const found = useMemo(
		() =>
			findProblems(deferredText, titleSong, {
				title: isOriginal,
				known: singers.flatMap((s) => [s.name, s.roman]).filter(Boolean),
			}),
		[deferredText, titleSong, isOriginal, singers],
	);
	// Ignored problems are hidden here and in the text, for this song only.
	const ignored = doc.ignored ?? NO_IGNORED;
	const { shown: problems, hidden } = useMemo(
		() => withoutIgnored(found, ignored),
		[found, ignored],
	);
	const ignore = useCallback(
		(problem: TranscriptProblem) =>
			save({ ignored: ignoreProblem(docRef.current.ignored ?? [], problem) }),
		[save],
	);
	const showIgnored = useCallback(() => save({ ignored: undefined }), [save]);
	const { loadAudio } = useLoadAudio();
	const openImportWithText = useSetAtom(openImportWithTextAtom);

	const fix = useCallback(
		(problem: TranscriptProblem) => {
			change(fixProblem(text, problem, titleSong));
			// Back to the text, where Ctrl+Z undoes the fix.
			editorRef.current
				?.querySelector<HTMLElement>(".cm-content")
				?.focus({ preventScroll: true });
		},
		[change, text, titleSong],
	);

	const pullText = useCallback(
		() => lyricsToText(store.get(lyricLinesAtom), LYRICS_TEXT_STYLES.genius),
		[store],
	);
	const copyText = useCallback(
		(current: string) => {
			navigator.clipboard.writeText(current).then(
				() =>
					toast.success(t("transcription.copied", "Copied to the clipboard.")),
				(e) => {
					error("Failed to copy the transcript", e);
					toast.error(t("transcription.copyFailed", "Couldn't copy the text."));
				},
			);
		},
		[t],
	);

	const toolsFor = useCallback(
		(target: TranscriptView): LyricMarkupTool[] => {
			const list: LyricMarkupTool[] = [];
			const filled = !!(
				target === "original" ? doc.original : doc[target]?.text
			)?.trim();
			if (target === "original")
				list.push({
					key: "pull",
					icon: <ArrowDownloadRegular />,
					label: t("transcription.pull", "Pull from lyrics"),
					hint: hasLyrics
						? t(
								"transcription.pullHint",
								"Fills this text from the lines in the Edit view, replacing what is here. Undo brings it back.",
							)
						: t(
								"transcription.pullDisabled",
								"There are no lines in the Edit view to pull yet.",
							),
					shortcut: cmdTranscribePull.atom,
					disabled: !hasLyrics,
					// Replaces the whole text, selection or not. Ctrl+Z brings it back.
					run: pullText,
				});
			if (target === "romanization")
				list.push({
					key: "romanize",
					icon: <TranslateRegular />,
					label: t("transcription.views.romanize", "Romanize"),
					hint: t(
						"transcription.views.romanizeHint",
						"Fills the empty rows with a romanization of the original, line by line. Needs the original text first.",
					),
					disabled: romanizing || !hasOriginal,
					run: (current) => {
						void romanize();
						return current;
					},
				});
			list.push({
				key: "copy",
				icon: <CopyRegular />,
				label: t("common.copy", "Copy"),
				hint: filled
					? t(
							"transcription.copyHint",
							"Copies this whole text as written, with its section headers and any <i> and <b> tags. Problems never stop it.",
						)
					: t("transcription.copyDisabled", "There is nothing to copy yet."),
				shortcut: cmdTranscribeCopy.atom,
				disabled: !filled,
				run: (current) => {
					copyText(current);
					return current;
				},
			});
			// Opens the importer; nothing in the editor changes until it is confirmed there.
			if (target === "original")
				list.push({
					key: "send",
					icon: <SendRegular />,
					label: t("transcription.send", "Send to editor"),
					hint: filled
						? t(
								"transcription.sendHint",
								"Opens Import lyrics with this text, without the italic and bold tags. Nothing changes until you import.",
							)
						: t("transcription.sendDisabled", "There is nothing to send yet."),
					disabled: !filled,
					run: (current) => {
						openImportWithText(textForImport(current));
						return current;
					},
				});
			return list;
		},
		[
			doc,
			hasLyrics,
			hasOriginal,
			romanizing,
			romanize,
			pullText,
			copyText,
			openImportWithText,
			t,
		],
	);

	const viewOptions = useMemo(
		() => [
			{
				value: "original" as const,
				label: t("transcription.views.original", "Original"),
			},
			{
				value: "romanization" as const,
				label: t("transcription.views.romanization", "Romanization"),
			},
			{
				value: "translation" as const,
				label: t("transcription.views.translation", "Translation"),
			},
		],
		[t],
	);
	// The original, dimmed, on the rows still to be written.
	const guide = useMemo(
		() => guideLines(doc.original, styles.ghost),
		[doc.original],
	);
	const bindings = useAtomValue(bindingsAtom);
	const pasteKeys = bindings
		.get(cmdTranscribePasteSection.id)
		?.find((list) => list.length > 0);
	const pasteKey = pasteKeys
		? formatKeyBindingsAsArray(pasteKeys).join("+")
		: "";
	// The offer to repeat an earlier section under a header typed again.
	const offer = useMemo(
		() =>
			sectionOffer((type) => {
				const label = t(
					"transcription.pasteSection",
					"Paste the earlier {section}",
					{ section: type },
				);
				return pasteKey ? `${label} (${pasteKey})` : label;
			}, styles.offer),
		[pasteKey, t],
	);
	// Where each text's cursor is, to show who sings the section it is in.
	const [cursors, setCursors] = useState<Record<TranscriptView, number>>({
		original: 0,
		romanization: 0,
		translation: 0,
	});
	const track = useMemo(() => {
		const watch = (target: TranscriptView) =>
			EditorView.updateListener.of((update) => {
				if (!update.selectionSet && !update.docChanged) return;
				const head = update.state.selection.main.head;
				setCursors((now) =>
					now[target] === head ? now : { ...now, [target]: head },
				);
			});
		return {
			original: watch("original"),
			romanization: watch("romanization"),
			translation: watch("translation"),
		};
	}, []);
	// Headers are plain text here; this only colours and styles what is typed.
	const marks = useMemo(() => {
		const make = (kind: "name" | "roman") =>
			transcriptMarks({ singers, kind, classes: MARK_CLASSES });
		return { original: make("name"), other: make("roman") };
	}, [singers]);
	const extensionsFor = useMemo(
		() => ({
			original: [offer, marks.original, track.original],
			romanization: [offer, guide, marks.other, track.romanization],
			translation: [offer, guide, marks.other, track.translation],
		}),
		[offer, guide, marks, track],
	);
	const voices = useMemo(
		() => sectionVoices(deferredText, cursors[view], singers),
		[deferredText, cursors, view, singers],
	);

	const editorView = useCallback(() => {
		// The opened texts stay in the page; only the shown one is the editor.
		const dom = editorRef.current?.querySelector<HTMLElement>(
			"[data-shown] .cm-editor",
		);
		return dom ? EditorView.findFromDOM(dom) : null;
	}, []);

	// The text that comes in is scrolled to the same section, and the same
	// distance into it, as the one that was left. Its lines were measured while it
	// was out of sight, so it lands in place before anything is painted.
	// biome-ignore lint/correctness/useExhaustiveDependencies: it runs when another text is shown.
	useEffect(() => {
		const anchor = followScroll.current;
		followScroll.current = null;
		const target = anchor && editorView();
		if (!anchor || !target) return;
		const { doc } = target.state;
		const at = doc.line(rowAt(doc.toString(), anchor) + 1).from;
		// The lines far from the old view are only estimated until they are drawn,
		// so the editor keeps this target through its next measurements instead of
		// leaving it where the estimate put it.
		target.scrollDOM.scrollTop = target.lineBlockAt(at).top;
		target.dispatch({ effects: EditorView.scrollIntoView(at, { y: "start" }) });
	}, [view, editorView]);

	// Underlines what is wrong, in the text that is shown. Another text gets
	// its own when it is opened.
	const problemMessages = useProblemMessages();
	// biome-ignore lint/correctness/useExhaustiveDependencies: `view` is when another text is the shown editor, even if its problems are the same as before.
	useEffect(() => {
		const marks = problems.flatMap((problem) =>
			problem.spans.map(([from, to]) => ({
				row: problem.row,
				text: problem.text,
				from,
				to,
				title: problemMessages[problem.kind],
			})),
		);
		editorView()?.dispatch({ effects: setProblemMarks.of(marks) });
	}, [problems, problemMessages, editorView, view]);

	const badHeader = useCallback(
		() =>
			toast.info(
				t(
					"transcription.problem.singerHeader",
					"This header's singers aren't in Genius's format, so they're left alone",
				),
			),
		[t],
	);

	// The line, or the selection, sung by one of the singers.
	const assign = useCallback(
		(singer: Singer, add: boolean) => {
			const view = editorView();
			if (!view) return;
			const before = view.state.doc.toString();
			const { from, to } = view.state.selection.main;
			const result = assignSinger(before, from, to, singer, {
				add,
				singers: docRef.current.singers,
				kind: isOriginal ? "name" : "roman",
			});
			if (result === "noHeader")
				toast.info(
					t(
						"transcription.singers.noHeader",
						"Put a section header like [Verse 1] above these lines first.",
					),
				);
			if (result === "badHeader") badHeader();
			if (typeof result === "string") return;
			let text = result.text;
			if (!isOriginal) {
				// The same rows of the original go to the same singer, and these rows
				// then sing as theirs do.
				const { original, singers } = docRef.current;
				const range = originalSelection(before, original, from, to);
				const mirrored =
					range &&
					assignSinger(original, range.from, range.to, singer, {
						add,
						singers,
						kind: "name",
					});
				if (mirrored && typeof mirrored !== "string") {
					save({ original: mirrored.text });
					text = followOriginal(
						before,
						mirrored.text,
						singers,
						rowOfOffset(before, from),
						rowOfOffset(before, to),
					);
				}
			}
			view.dispatch({
				changes: lineChanges(before, text),
				selection: {
					anchor: Math.min(result.anchor, text.length),
					head: Math.min(result.head, text.length),
				},
				annotations: isolateHistory.of("full"),
				userEvent: "input.singer",
			});
			entered.current = text;
			view.focus();
			if (result.tooMany)
				toast.info(
					t(
						"transcription.singers.tooMany",
						"Genius shows at most four voices in a section, so its names were left out.",
					),
				);
		},
		[editorView, isOriginal, t, badHeader, save],
	);

	// Makes one singer the plain voice of the section the cursor is in.
	const plainVoice = useCallback(
		(name: string) => {
			const view = editorView();
			if (!view) return;
			const before = view.state.doc.toString();
			const edit = makePlain(before, view.state.selection.main.head, name, {
				singers: docRef.current.singers,
				kind: isOriginal ? "name" : "roman",
			});
			if (edit === "badHeader") return badHeader();
			if (!edit || edit.text === before) return;
			let text = edit.text;
			if (!isOriginal) {
				const { original, singers } = docRef.current;
				const head = view.state.selection.main.head;
				const at = originalSelection(before, original, head, head);
				const own = singers.find((s) => s.roman === name || s.name === name);
				const mirrored =
					at &&
					makePlain(original, at.from, own?.name ?? name, {
						singers,
						kind: "name",
					});
				if (mirrored && mirrored !== "badHeader") {
					if (mirrored.text !== original) save({ original: mirrored.text });
					const { from, to } = sectionRows(before, rowOfOffset(before, head));
					text = followOriginal(before, mirrored.text, singers, from, to);
				}
			}
			view.dispatch({
				changes: lineChanges(before, text),
				selection: { anchor: Math.min(edit.anchor, text.length) },
				annotations: isolateHistory.of("full"),
				userEvent: "input.singer",
			});
			entered.current = text;
			view.focus();
		},
		[editorView, isOriginal, badHeader, save],
	);

	// Italic or bold on the selection, or the cursor's row, as one undo step.
	const format = useCallback(
		(voice: typeof ITALIC | typeof BOLD) => {
			const view = editorView();
			if (!view) return;
			const { from, to } = view.state.selection.main;
			const edit = toggleVoice(view.state.doc.toString(), from, to, voice);
			if (!edit) return;
			view.dispatch({
				changes: { from: edit.from, to: edit.to, insert: edit.insert },
				selection: { anchor: edit.anchor, head: edit.head },
				annotations: isolateHistory.of("full"),
				userEvent: "input.format",
			});
			view.focus();
		},
		[editorView],
	);

	const actions = usePlaybackActions();
	const openPalette = useSetAtom(commandPaletteOpenAtom);
	// What each action does here. The palette and the text box share it.
	const runs = useMemo(() => {
		// Pull and Copy are no-ops when their buttons are greyed out.
		const pull = () => {
			if (isOriginal && store.get(hasLyricsToPullAtom)) change(pullText());
		};
		const copy = () => {
			if (hasText) copyText(text);
		};
		return new Map<string, Run>([
			[cmdTranscribePlayPause.id, actions.playPause],
			[cmdTranscribeSeekBackward.id, actions.seekBackward],
			[cmdTranscribeSeekForward.id, actions.seekForward],
			[cmdTranscribeSlower.id, actions.slower],
			[cmdTranscribeFaster.id, actions.faster],
			[cmdTranscribeResetSpeed.id, actions.resetSpeed],
			[cmdTranscribeVolumeDown.id, actions.volumeDown],
			[cmdTranscribeVolumeUp.id, actions.volumeUp],
			[cmdTranscribeToggleVocals.id, actions.toggleVocals],
			[cmdTranscribeBold.id, () => format(BOLD)],
			[cmdTranscribeItalic.id, () => format(ITALIC)],
			[
				cmdTranscribePasteSection.id,
				() => {
					const editor = editorView();
					if (editor) takeOffer(editor);
				},
			],
			[cmdTranscribePull.id, pull],
			[
				cmdTranscribeRomanize.id,
				() => {
					if (view === "romanization" && hasOriginal && !romanizing)
						void romanize();
				},
			],
			[cmdTranscribeCopy.id, copy],
			...cmdTranscribeSingers.map((command, index): [string, Run] => [
				command.id,
				() => {
					const singer = docRef.current.singers[index];
					if (singer) assign(singer, false);
				},
			]),
			...cmdTranscribeAlsoSingers.map((command, index): [string, Run] => [
				command.id,
				() => {
					const singer = docRef.current.singers[index];
					if (singer) assign(singer, true);
				},
			]),
		]);
	}, [
		actions,
		assign,
		change,
		copyText,
		editorView,
		format,
		hasOriginal,
		hasText,
		isOriginal,
		pullText,
		romanize,
		romanizing,
		store,
		text,
		view,
	]);

	const lastPress = useRef({ id: "", time: 0 });
	// Capture runs before the editor's own key handling.
	const onKeyDownCapture = useCallback(
		(event: KeyboardEvent<HTMLDivElement>) => {
			// A menu or panel inside the editor keeps its own keys.
			if (!(event.target as HTMLElement).closest?.(".cm-content")) return;
			const id = typingShortcut(event.nativeEvent, bindings);
			if (!id) return;
			event.preventDefault();
			event.stopPropagation();
			// Only seeking repeats while its keys are held.
			const seeks =
				id === cmdTranscribeSeekBackward.id ||
				id === cmdTranscribeSeekForward.id;
			if (event.repeat && !seeks) return;
			if (store.get(doublePressAtom(id))) {
				const last = lastPress.current;
				const again =
					last.id === id &&
					event.timeStamp - last.time <= DOUBLE_PRESS_WINDOW_MS;
				lastPress.current = again
					? { id: "", time: 0 }
					: { id, time: event.timeStamp };
				if (!again || event.repeat) return;
			}
			const run = runs.get(id);
			// The rest are the palette's own shortcuts, blocked while typing.
			if (run) run({ repeat: event.repeat, triggerTime: event.timeStamp });
			else openPalette(true);
		},
		[bindings, runs, store, openPalette],
	);

	// Still reading a loaded file's tags: say nothing rather than "no audio".
	const savedFor = song
		? t("transcription.savedFor", "Saved for {song}", { song: song.name })
		: audio.size
			? ""
			: t(
					"transcription.savedDraft",
					"No audio loaded. This text moves to the next song you open.",
				);

	return (
		<Flex direction="column" gap="2" p="3" className={styles.workspace}>
			{TYPING_COMMANDS.map((command) => {
				const run = runs.get(command.id);
				return (
					run && (
						<PaletteRunnable key={command.id} command={command} run={run} />
					)
				);
			})}
			<div className={styles.columns}>
				{/* Forwards the playback keys from the editor inside. */}
				<div
					ref={editorRef}
					className={styles.editor}
					onKeyDownCapture={onKeyDownCapture}
				>
					{/* An editor per text, so undo never brings another one's back. */}
					{VIEWS.filter((target) => opened.has(target)).map((target) => (
						<div
							key={target}
							className={styles.host}
							hidden={target !== view}
							data-shown={target === view ? "" : undefined}
						>
							<LyricMarkupEditor
								value={
									target === "original"
										? doc.original
										: (doc[target]?.text ?? "")
								}
								onChange={changes[target]}
								format={PLAIN_TEXT_MARKUP}
								ariaLabel={t("transcription.textLabel", "Transcript")}
								placeholder={
									target === "original"
										? t(
												"transcription.placeholder",
												"Type the lyrics as you hear them, one line per row. Put section headers like [Verse 1] on their own row.",
											)
										: t(
												"transcription.views.empty",
												"Write the original first. Its sections and lines show up here.",
											)
								}
								tools={toolsFor(target)}
								leading={
									<OptionPicker
										variant="segmented"
										label={t("transcription.views.label", "Which text")}
										value={view}
										options={viewOptions}
										onValueChange={show}
									/>
								}
								extensions={extensionsFor[target]}
								textOnly
							/>
						</div>
					))}
				</div>
				<div className={styles.side}>
					<Singers
						singers={singers}
						keys={cmdTranscribeSingers.map((command) => {
							const keys = bindings
								.get(command.id)
								?.find((list) => list.length > 0);
							return keys ? formatKeyBindingsAsArray(keys).join("+") : "";
						})}
						voices={voices}
						onChange={(next) => save({ singers: next })}
						onAssign={assign}
						onMakePlain={plainVoice}
					/>
					<Problems
						problems={problems}
						hidden={hidden}
						onFix={fix}
						onIgnore={ignore}
						onShowIgnored={showIgnored}
					/>
				</div>
			</div>
			<Flex justify="between" align="center" gap="3" wrap="wrap">
				<Flex className={styles.saved}>
					<Flex align="center" gap="2" wrap="wrap">
						<Text
							size="1"
							color={saveFailed ? "red" : "gray"}
							role={saveFailed ? "alert" : undefined}
						>
							{saveFailed
								? t(
										"transcription.saveFailed",
										"Couldn't save this text. Copy it before closing.",
									)
								: savedFor}
						</Text>
						<InfoTip
							text={t(
								"transcription.about",
								"Write the lyrics as plain text here. It saves on this device, one text per song. A draft goes with the next song you open.",
							)}
						/>
						{/* The only other way is the music note in the player, with no label. */}
						{!song && !audio.size && !saveFailed && (
							<Button
								size="1"
								variant="ghost"
								color="gray"
								onClick={() => void loadAudio()}
							>
								{t("transcription.openAudio", "Open audio")}
							</Button>
						)}
					</Flex>
				</Flex>
				<Shortcuts bindings={bindings} />
			</Flex>
		</Flex>
	);
}

/** What each problem says, in the list and when hovering it in the text. */
function useProblemMessages(): Record<ProblemKind, string> {
	const { t } = useTranslation();
	return useMemo(
		() => ({
			noTitle: t(
				"transcription.problem.noTitle",
				"No song title header on top",
			),
			lineStart: t(
				"transcription.problem.lineStart",
				"Starts with a lowercase letter",
			),
			adLib: t(
				"transcription.problem.adLib",
				"Ad-lib starts with a lowercase letter",
			),
			curlyQuotes: t("transcription.problem.curlyQuotes", "Curly quotes"),
			exclamations: t(
				"transcription.problem.exclamations",
				"More than one exclamation mark",
			),
			lineEnd: t(
				"transcription.problem.lineEnd",
				"Comma, period or ellipsis at the end of the line",
			),
			hook: t("transcription.problem.hook", "Genius uses [Chorus], not [Hook]"),
			headerNumber: t(
				"transcription.problem.headerNumber",
				"Only verses are numbered",
			),
			onlyVerseNumber: t(
				"transcription.problem.onlyVerseNumber",
				"A single verse isn't numbered",
			),
			tab: t("transcription.problem.tab", "Tab inside the line"),
			singerHeader: t(
				"transcription.problem.singerHeader",
				"This header's singers aren't in Genius's format, so they're left alone",
			),
		}),
		[t],
	);
}

function Problems({
	problems,
	hidden,
	onFix,
	onIgnore,
	onShowIgnored,
}: {
	problems: TranscriptProblem[];
	/** How many problems the song's ignores are hiding. */
	hidden: number;
	onFix: (problem: TranscriptProblem) => void;
	onIgnore: (problem: TranscriptProblem) => void;
	onShowIgnored: () => void;
}) {
	const { t } = useTranslation();
	const messages = useProblemMessages();
	return (
		<section
			className={`${styles.panel} ${styles.problems}`}
			aria-labelledby="transcription-problems"
		>
			<Flex align="center" gap="2" className={styles.panelHeader}>
				<Text id="transcription-problems" size="2" weight="medium">
					{t("transcription.problems", "Problems")}
				</Text>
				<InfoTip
					text={t(
						"transcription.problemsNote",
						"Checked against Genius's lyrics rules. They are only suggestions.",
					)}
				/>
				{problems.length > 0 && (
					<Badge color="gray" radius="full">
						{problems.length}
					</Badge>
				)}
			</Flex>
			{problems.length === 0 ? (
				<Flex align="center" gap="2" p="3" className={styles.none}>
					<CheckmarkCircleRegular />
					<Text size="2">
						{t("transcription.noProblems", "No problems found.")}
					</Text>
				</Flex>
			) : (
				<ul className={styles.problemList}>
					{problems.map((problem) => (
						<li
							key={`${problem.row}-${problem.kind}`}
							className={styles.problem}
						>
							<div className={styles.problemText}>
								<Text as="div" size="2">
									{messages[problem.kind]}
								</Text>
								{/* Wraps: cut off, the preview could hide what Fix changes. */}
								{problem.fixed && (
									<Text as="div" size="1" color="gray">
										{/* The arrow marks what Fix will leave in that row. */}
										{/* The title is added above the text, not on a line of it. */}
										{problem.kind !== "noTitle" &&
											`${t("transcription.lineNumber", "Line {line}", { line: problem.row + 1 })} `}
										→ {problem.fixed.trim()}
									</Text>
								)}
								{/* No fix to show: show the row that has to be changed by hand. */}
								{!problem.fixed && problem.kind === "singerHeader" && (
									<Text as="div" size="1" color="gray">
										{problem.text.trim()}
									</Text>
								)}
							</div>
							<Flex align="center" gap="1" className={styles.problemActions}>
								{problem.fixed && (
									<Button
										size="1"
										variant="soft"
										color="gray"
										onClick={() => onFix(problem)}
									>
										{t("transcription.fix", "Fix")}
									</Button>
								)}
								<ActionTooltip
									label={t("transcription.ignore", "Ignore")}
									description={t(
										"transcription.ignoreHint",
										"Hides this problem for this song. Show ignored brings it back.",
									)}
								>
									<Button
										size="1"
										variant="ghost"
										color="gray"
										onClick={() => onIgnore(problem)}
									>
										{t("transcription.ignore", "Ignore")}
									</Button>
								</ActionTooltip>
							</Flex>
						</li>
					))}
				</ul>
			)}
			{hidden > 0 && (
				<Flex className={styles.ignored}>
					<Button size="1" variant="ghost" color="gray" onClick={onShowIgnored}>
						{t("transcription.showIgnored", "Show ignored ({count})", {
							count: hidden,
						})}
					</Button>
				</Flex>
			)}
		</section>
	);
}

/** Bold, italic and play or pause: what a first song needs. */
const MAIN_SHORTCUTS = 3;

/** The keys that reach the player while typing, as currently bound. */
function Shortcuts({
	bindings,
}: {
	bindings: ReadonlyMap<string, string[][]>;
}) {
	const { t } = useTranslation();
	const step = useAtomValue(seekStepAtom);
	const hasVocals = !!useAtomValue(audioTracksAtom).vocals;
	// An action's first shortcut; nothing when it has none.
	const chord = (command: KeyBindingCommand) => {
		const keys = bindings.get(command.id)?.find((list) => list.length > 0);
		return keys ? formatKeyBindingsAsArray(keys) : [];
	};
	const rows: [string, string[][]][] = [
		[t("transcription.keys.bold", "Bold"), [chord(cmdTranscribeBold)]],
		[t("transcription.keys.italic", "Italic"), [chord(cmdTranscribeItalic)]],
		[
			t("transcription.keys.playPause", "Play or pause"),
			[chord(cmdTranscribePlayPause)],
		],
		[
			t("transcription.keys.seek", "Seek {step}s", { step }),
			[chord(cmdTranscribeSeekBackward), chord(cmdTranscribeSeekForward)],
		],
		[
			t("transcription.keys.speed", "Speed"),
			[chord(cmdTranscribeSlower), chord(cmdTranscribeFaster)],
		],
		[
			t("transcription.keys.resetSpeed", "Normal speed"),
			[chord(cmdTranscribeResetSpeed)],
		],
		[
			t("transcription.keys.volume", "Volume"),
			[chord(cmdTranscribeVolumeDown), chord(cmdTranscribeVolumeUp)],
		],
	];
	if (hasVocals)
		rows.push([
			t("transcription.keys.vocals", "Vocals only"),
			[chord(cmdTranscribeToggleVocals)],
		]);
	const bound = rows.filter(([, chords]) =>
		chords.some((keys) => keys.length > 0),
	);
	const row = ([label, chords]: [string, string[][]]) => (
		<li key={label}>
			<Text size="1" color="gray" className={styles.shortcut}>
				{chords
					.filter((keys) => keys.length > 0)
					.map((keys, index) => (
						<span key={keys.join("+")}>
							{index > 0 && " / "}
							<Kbd size="1">{keys.join("+")}</Kbd>
						</span>
					))}{" "}
				{label}
			</Text>
		</li>
	);
	// Typing comes first; the player's keys are one click away.
	return (
		<Flex align="center" gap="3" wrap="wrap" justify="end">
			<Flex
				asChild
				gap="3"
				wrap="wrap"
				justify="end"
				className={styles.shortcuts}
			>
				<ul
					aria-label={t(
						"transcription.keys.label",
						"Shortcuts in the text box",
					)}
				>
					{bound.slice(0, MAIN_SHORTCUTS).map(row)}
				</ul>
			</Flex>
			{bound.length > MAIN_SHORTCUTS && (
				<Popover.Root>
					<Popover.Trigger>
						<Button size="1" variant="ghost" color="gray">
							{t("transcription.keys.all", "All shortcuts")}
						</Button>
					</Popover.Trigger>
					<Popover.Content size="1" align="end">
						<Flex asChild direction="column" gap="2" className={styles.allKeys}>
							<ul>{bound.map(row)}</ul>
						</Flex>
					</Popover.Content>
				</Popover.Root>
			)}
		</Flex>
	);
}

export default TranscriptionWorkspace;
