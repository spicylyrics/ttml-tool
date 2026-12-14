import {
	ArrowDownloadRegular,
	CheckmarkCircleRegular,
	CopyRegular,
} from "@fluentui/react-icons";
import { Badge, Button, Flex, Kbd, Text } from "@radix-ui/themes";
import { atom, useAtomValue, useStore } from "jotai";
import {
	type KeyboardEvent,
	memo,
	useCallback,
	useDeferredValue,
	useMemo,
	useRef,
	useState,
} from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
	LyricMarkupEditor,
	type LyricMarkupTool,
} from "$/components/LyricMarkupEditor";
import { PLAIN_TEXT_MARKUP } from "$/components/LyricMarkupEditor/plain-text-format";
import { usePlaybackActions } from "$/modules/audio/hooks/usePlaybackActions";
import { loadedAudioAtom, seekStepAtom } from "$/modules/audio/states";
import {
	LYRICS_TEXT_STYLES,
	lyricsToText,
} from "$/modules/project/logic/lyrics-text";
import { loadedAudioSongAtom } from "$/modules/project/song-metadata-state";
import {
	keyPlaybackRateDownAtom,
	keyPlaybackRateResetAtom,
	keyPlaybackRateUpAtom,
	keyPlayPauseAtom,
	keySeekBackwardAtom,
	keySeekForwardAtom,
	keyVolumeDownAtom,
	keyVolumeUpAtom,
} from "$/states/keybindings.ts";
import { lyricLinesAtom } from "$/states/main";
import { formatKeyBindingsAsArray } from "$/utils/keybindings";
import { error } from "$/utils/logging";
import {
	findProblems,
	fixProblem,
	type ProblemKind,
	type TranscriptProblem,
} from "../logic/transcript-checks";
import {
	openText,
	type TranscriptSong,
	transcriptSong,
	writeText,
} from "../logic/transcript-store";
import {
	type PlaybackAction,
	typingBinding,
	typingShortcut,
} from "../logic/transcription-keys";
import styles from "./TranscriptionWorkspace.module.css";

const hasLyricsAtom = atom((get) =>
	get(lyricLinesAtom).lyricLines.some((line) =>
		line.words.some((word) => word.word.trim()),
	),
);

const bindingsAtom = atom(
	(get): Record<PlaybackAction, string[]> => ({
		playPause: get(keyPlayPauseAtom),
		seekBackward: get(keySeekBackwardAtom),
		seekForward: get(keySeekForwardAtom),
		volumeUp: get(keyVolumeUpAtom),
		volumeDown: get(keyVolumeDownAtom),
		slower: get(keyPlaybackRateDownAtom),
		faster: get(keyPlaybackRateUpAtom),
		resetSpeed: get(keyPlaybackRateResetAtom),
	}),
);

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
	const hasLyrics = useAtomValue(hasLyricsAtom);
	const [text, setText] = useState(() => openText(localStorage, song?.id));
	const [saveFailed, setSaveFailed] = useState(false);
	const editorRef = useRef<HTMLDivElement>(null);

	const change = useCallback(
		(next: string) => {
			setText(next);
			setSaveFailed(!writeText(localStorage, song?.id, next));
		},
		[song?.id],
	);

	const deferredText = useDeferredValue(text);
	const problems = useMemo(() => findProblems(deferredText), [deferredText]);

	const fix = useCallback(
		(problem: TranscriptProblem) => {
			change(fixProblem(text, problem));
			// Back to the text, where Ctrl+Z undoes the fix.
			editorRef.current
				?.querySelector<HTMLElement>(".cm-content")
				?.focus({ preventScroll: true });
		},
		[change, text],
	);

	const tools = useMemo<LyricMarkupTool[]>(
		() => [
			{
				key: "pull",
				icon: <ArrowDownloadRegular />,
				label: t("transcription.pull", "Pull from lyrics"),
				disabled: !hasLyrics,
				// Replaces the whole text, selection or not. Ctrl+Z brings it back.
				run: () =>
					lyricsToText(store.get(lyricLinesAtom), LYRICS_TEXT_STYLES.genius),
			},
			{
				key: "copy",
				icon: <CopyRegular />,
				label: t("common.copy", "Copy"),
				disabled: !text.trim(),
				run: (current) => {
					navigator.clipboard.writeText(current).then(
						() =>
							toast.success(
								t("transcription.copied", "Copied to the clipboard."),
							),
						(e) => {
							error("Failed to copy the transcript", e);
							toast.error(
								t("transcription.copyFailed", "Couldn't copy the text."),
							);
						},
					);
					return current;
				},
			},
		],
		[hasLyrics, store, t, text],
	);

	const actions = usePlaybackActions();
	const bindings = useAtomValue(bindingsAtom);
	// Capture runs before the editor's own key handling.
	const onKeyDownCapture = useCallback(
		(event: KeyboardEvent<HTMLDivElement>) => {
			// A menu or panel inside the editor keeps its own keys.
			if (!(event.target as HTMLElement).closest?.(".cm-content")) return;
			const action = typingShortcut(event.nativeEvent, bindings);
			if (!action) return;
			event.preventDefault();
			event.stopPropagation();
			const seeks = action === "seekBackward" || action === "seekForward";
			// Only seeking repeats while its keys are held.
			if (event.repeat && !seeks) return;
			actions[action]({
				repeat: event.repeat,
				triggerTime: event.timeStamp,
			});
		},
		[actions, bindings],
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
			<div className={styles.columns}>
				{/* Forwards the playback keys from the editor inside. */}
				<div
					ref={editorRef}
					className={styles.editor}
					onKeyDownCapture={onKeyDownCapture}
				>
					<LyricMarkupEditor
						value={text}
						onChange={change}
						format={PLAIN_TEXT_MARKUP}
						ariaLabel={t("transcription.textLabel", "Transcript")}
						placeholder={t(
							"transcription.placeholder",
							"Type the lyrics as you hear them, one line per row. Put section headers like [Verse 1] on their own row.",
						)}
						tools={tools}
						textOnly
					/>
				</div>
				<Problems problems={problems} onFix={fix} />
			</div>
			<Flex justify="between" align="start" gap="3" wrap="wrap">
				<Text
					size="1"
					color={saveFailed ? "red" : "gray"}
					role={saveFailed ? "alert" : undefined}
					className={styles.saved}
				>
					{saveFailed
						? t(
								"transcription.saveFailed",
								"Couldn't save this text. Copy it before closing.",
							)
						: savedFor}
				</Text>
				<Shortcuts bindings={bindings} />
			</Flex>
		</Flex>
	);
}

function Problems({
	problems,
	onFix,
}: {
	problems: TranscriptProblem[];
	onFix: (problem: TranscriptProblem) => void;
}) {
	const { t } = useTranslation();
	const messages: Record<ProblemKind, string> = {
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
		hook: t("transcription.problem.hook", "Genius uses [Chorus], not [Hook]"),
		headerNumber: t(
			"transcription.problem.headerNumber",
			"Only verses are numbered",
		),
		onlyVerseNumber: t(
			"transcription.problem.onlyVerseNumber",
			"A single verse isn't numbered",
		),
	};
	return (
		<section
			className={styles.problems}
			aria-labelledby="transcription-problems"
		>
			<Flex align="center" gap="2" className={styles.problemsHeader}>
				<Text id="transcription-problems" size="2" weight="medium">
					{t("transcription.problems", "Problems")}
				</Text>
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
								<Text as="div" size="1" color="gray">
									{/* The arrow marks what Fix will leave in that row. */}
									{problem.line !== undefined &&
										`${t("transcription.lineNumber", "Line {line}", { line: problem.line })} `}
									→ {problem.fixed.trim()}
								</Text>
							</div>
							<Button
								size="1"
								variant="soft"
								color="gray"
								onClick={() => onFix(problem)}
							>
								{t("transcription.fix", "Fix")}
							</Button>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

/** The keys that reach the player while typing, as currently bound. */
function Shortcuts({
	bindings,
}: {
	bindings: Record<PlaybackAction, string[]>;
}) {
	const { t } = useTranslation();
	const step = useAtomValue(seekStepAtom);
	const chord = (binding: string[]) =>
		binding.length ? formatKeyBindingsAsArray(typingBinding(binding)) : [];
	// Linux and Windows desktops keep Alt+Space for themselves, so don't
	// advertise it there. It still works wherever it gets through.
	const playPause = chord(bindings.playPause);
	const taken =
		playPause.join("+") === "Alt+Space" && !navigator.userAgent.includes("Mac");
	const rows: [string, string[][]][] = [
		[
			t("transcription.keys.playPause", "Play or pause"),
			[["Esc"], taken ? [] : playPause],
		],
		[
			t("transcription.keys.seek", "Seek {step}s", { step }),
			[chord(bindings.seekBackward), chord(bindings.seekForward)],
		],
		[
			t("transcription.keys.speed", "Speed"),
			[chord(bindings.slower), chord(bindings.faster)],
		],
		[
			t("transcription.keys.resetSpeed", "Normal speed"),
			[chord(bindings.resetSpeed)],
		],
		[
			t("transcription.keys.volume", "Volume"),
			[chord(bindings.volumeDown), chord(bindings.volumeUp)],
		],
	];
	return (
		<Flex
			asChild
			gap="3"
			wrap="wrap"
			justify="end"
			className={styles.shortcuts}
		>
			<ul
				aria-label={t("transcription.keys.label", "Shortcuts in the text box")}
			>
				{rows.map(([label, chords]) => (
					<li key={label}>
						<Text size="1" color="gray">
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
				))}
			</ul>
		</Flex>
	);
}

export default TranscriptionWorkspace;
