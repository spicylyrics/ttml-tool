import {
	Button,
	Checkbox,
	Dialog,
	Flex,
	ScrollArea,
	Text,
	VisuallyHidden,
} from "@radix-ui/themes";
import { useAtom, useStore } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import {
	LyricMarkupEditor,
	type LyricMarkupFormat,
} from "$/components/LyricMarkupEditor";
import { OptionPicker } from "$/components/OptionPicker";
import {
	type BackgroundPlacement,
	LYRICS_TEXT_STYLES,
	type LyricsTextLines,
	type LyricsTextOptions,
	type LyricsTextStyle,
	lyricsToText,
	STYLE_KEYS,
	styleOf,
} from "$/modules/project/logic/lyrics-text";
import { copyAsTextDialogAtom } from "$/states/dialogs.ts";
import { lyricLinesAtom } from "$/states/main.ts";
import { error as logError } from "$/utils/logging.ts";
import styles from "./CopyAsTextDialog.module.css";

const copyAsTextOptionsAtom = atomWithStorage<LyricsTextOptions>(
	"copyAsText.options",
	LYRICS_TEXT_STYLES.plain,
	undefined,
	{ getOnInit: true },
);

/** Headers as pills, everything else as plain rows: no prefixes, no splits. */
const PREVIEW_FORMAT: LyricMarkupFormat = {
	mode: "lyric",
	lineSeparatorMode: "interleaved-line",
	lineSeparator: "|",
	swapTransAndRoman: false,
	wordSeparator: "",
	enableSpecialPrefix: false,
	bgLyricPrefix: "",
	duetLyricPrefix: "",
	makeSections: true,
};

export const CopyAsTextDialog = () => {
	const [open, setOpen] = useAtom(copyAsTextDialogAtom);
	return (
		<Dialog.Root open={open} onOpenChange={setOpen}>
			<Dialog.Content className={styles.content} maxWidth="1000px">
				{open && <CopyAsTextBody onDone={() => setOpen(false)} />}
			</Dialog.Content>
		</Dialog.Root>
	);
};

function CopyAsTextBody({ onDone }: { onDone: () => void }) {
	const { t } = useTranslation();
	const store = useStore();
	const [lyrics] = useState(() => store.get(lyricLinesAtom));
	const [options, setOptions] = useAtom(copyAsTextOptionsAtom);
	const [available] = useState(() => ({
		translation: lyrics.lyricLines.some(
			(line) => !!line.translatedLyric.trim(),
		),
		romanization: lyrics.lyricLines.some((line) => !!line.romanLyric.trim()),
	}));
	const current = useMemo(() => {
		// Older saved options may miss a field added since.
		const merged = { ...LYRICS_TEXT_STYLES.plain, ...options };
		// A text this song doesn't have falls back to the original.
		if (merged.lines !== "original" && !available[merged.lines])
			merged.lines = "original";
		return merged;
	}, [options, available]);
	const generated = useMemo(
		() => lyricsToText(lyrics, current),
		[lyrics, current],
	);
	const [text, setText] = useState(generated);
	// A setting change rebuilds the text.
	useEffect(() => setText(generated), [generated]);
	const edited = text !== generated;

	const set = (patch: Partial<LyricsTextOptions>) =>
		setOptions({ ...current, ...patch });
	const style = styleOf(current) ?? "custom";
	const lineOptions = (
		[
			["original", t("copyAsText.linesOptions.original", "Original")],
			["translation", t("copyAsText.linesOptions.translation", "Translation")],
			[
				"romanization",
				t("copyAsText.linesOptions.romanization", "Romanization"),
			],
		] as const
	)
		.filter(([value]) => value === "original" || available[value])
		.map(([value, label]) => ({ value, label }));

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(text);
			toast.success(t("copyAsText.copied", "Copied the lyrics"));
			onDone();
		} catch (e) {
			logError("Copy as text failed", e);
			toast.error(t("copyAsText.copyFailed", "Couldn't copy the lyrics"));
		}
	};

	const toggle = (
		key: "headers" | "sectionGaps" | "voiceTags" | "keepOriginal",
		label: string,
	) => (
		<Text as="label" size="2">
			<Flex gap="2" align="center">
				<Checkbox
					checked={current[key]}
					onCheckedChange={(checked) => set({ [key]: checked === true })}
				/>
				{label}
			</Flex>
		</Text>
	);

	return (
		<>
			<Dialog.Title mb="0">
				{t("copyAsText.title", "Copy as text")}
			</Dialog.Title>
			<VisuallyHidden>
				<Dialog.Description>
					{t(
						"copyAsText.description",
						"Copy the lyrics as plain text, set up for where you paste them.",
					)}
				</Dialog.Description>
			</VisuallyHidden>

			<div className={styles.body}>
				<Flex direction="column" gap="2" className={styles.main}>
					<LyricMarkupEditor
						value={text}
						onChange={setText}
						format={PREVIEW_FORMAT}
						ariaLabel={t("copyAsText.textLabel", "Text to copy")}
						textOnly
					/>
					<Text size="1" color="gray">
						{edited
							? t(
									"copyAsText.editedHint",
									"Changing a setting rebuilds the text and drops your edits.",
								)
							: t(
									"copyAsText.editHint",
									"Edit the text here before copying if you need to.",
								)}
					</Text>
				</Flex>
				<ScrollArea type="auto" scrollbars="vertical" className={styles.side}>
					<Flex direction="column" gap="4" className={styles.sideInner}>
						<Flex direction="column" gap="2">
							<Text size="2" weight="medium">
								{t("copyAsText.style", "Style")}
							</Text>
							<OptionPicker<LyricsTextStyle | "custom">
								variant="segmented"
								fullWidth
								size="2"
								label={t("copyAsText.style", "Style")}
								value={style}
								onValueChange={(next) => {
									if (next === "custom") return;
									const preset = LYRICS_TEXT_STYLES[next];
									set(
										Object.fromEntries(
											STYLE_KEYS.map((key) => [key, preset[key]]),
										),
									);
								}}
								options={[
									{
										value: "plain",
										label: t("copyAsText.styles.plain", "Plain text"),
									},
									{
										value: "genius",
										label: t("copyAsText.styles.genius", "Genius"),
									},
									...(style === "custom"
										? [
												{
													value: "custom" as const,
													label: t("copyAsText.styles.custom", "Custom"),
												},
											]
										: []),
								]}
							/>
						</Flex>
						<Flex direction="column" gap="2">
							{toggle("headers", t("copyAsText.headers", "Section headers"))}
							{toggle(
								"sectionGaps",
								t("copyAsText.sectionGaps", "Blank line between sections"),
							)}
							{toggle(
								"voiceTags",
								t(
									"copyAsText.voiceTags",
									"Bold duet lines, italic background vocals",
								),
							)}
						</Flex>
						<Flex direction="column" gap="2" align="start">
							<Text size="2" weight="medium">
								{t("copyAsText.background", "Background vocals")}
							</Text>
							<OptionPicker<BackgroundPlacement>
								size="2"
								label={t("copyAsText.background", "Background vocals")}
								value={current.background}
								onValueChange={(background) => set({ background })}
								options={[
									{
										value: "inline",
										label: t(
											"copyAsText.backgroundOptions.inline",
											"After their line",
										),
										description: t(
											"copyAsText.backgroundOptions.inlineHint",
											"In parentheses at the end of the line they go with",
										),
									},
									{
										value: "ownLine",
										label: t(
											"copyAsText.backgroundOptions.ownLine",
											"On their own line",
										),
										description: t(
											"copyAsText.backgroundOptions.ownLineHint",
											"In parentheses on a line of their own",
										),
									},
									{
										value: "omit",
										label: t("copyAsText.backgroundOptions.omit", "Leave out"),
									},
								]}
							/>
						</Flex>
						{lineOptions.length > 1 && (
							<Flex direction="column" gap="2" align="start">
								<Text size="2" weight="medium">
									{t("copyAsText.lines", "Lines")}
								</Text>
								<OptionPicker<LyricsTextLines>
									size="2"
									label={t("copyAsText.lines", "Lines")}
									value={current.lines}
									onValueChange={(lines) => set({ lines })}
									options={lineOptions}
								/>
								{current.lines !== "original" && (
									<>
										<Text size="1" color="gray">
											{t(
												"copyAsText.linesHint",
												"Each line is replaced, like a Genius translation page. Lines without one stay as they are.",
											)}
										</Text>
										{toggle(
											"keepOriginal",
											t("copyAsText.keepOriginal", "Original line above each"),
										)}
									</>
								)}
							</Flex>
						)}
					</Flex>
				</ScrollArea>
			</div>

			<Flex align="center" justify="end" gap="2">
				<Dialog.Close>
					<Button variant="soft" color="gray">
						{t("common.cancel", "Cancel")}
					</Button>
				</Dialog.Close>
				<Button onClick={copy} disabled={!text.trim()}>
					{t("common.copy", "Copy")}
				</Button>
			</Flex>
		</>
	);
}
