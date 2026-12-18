import { AddRegular, DismissRegular } from "@fluentui/react-icons";
import {
	Button,
	Flex,
	IconButton,
	Kbd,
	Text,
	TextField,
} from "@radix-ui/themes";
import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import { singerName, type Voice } from "../logic/singers";
import { hueOf } from "../logic/transcript-marks";
import type { Singer } from "../logic/transcript-store";
import styles from "./TranscriptionWorkspace.module.css";

/**
 * The colour of each singer in the text, here beside their name (which says it
 * too). Singers who sing together overlap in one small pair, never a colour of
 * their own.
 */
export function Dots({ indices }: { indices: readonly number[] }) {
	const shown = indices.filter((index) => index >= 0);
	return shown.length === 0 ? null : (
		<span aria-hidden="true" className={styles.dots}>
			{shown.map((index) => (
				<span
					key={index}
					className={`${styles.dot} ${styles[`hue${hueOf(index)}` as "hue0"]}`}
				/>
			))}
		</span>
	);
}

/** How each of a section's voices is written: none, italic, bold, both. */
const LOOKS = ["plain", "italic", "bold", "boldItalic"] as const;

/**
 * Who sings in this song. Clicking one gives them the selected lines or the
 * line under the cursor, which writes the section header and the formatting.
 */
export function Singers({
	singers,
	keys,
	voices,
	onChange,
	onAssign,
	onMakePlain,
}: {
	singers: readonly Singer[];
	/** The key bound for each of the first singers, or "" for none. */
	keys: readonly string[];
	/** Who sings the section under the cursor, plain voice first. */
	voices: readonly Voice[];
	onChange: (singers: Singer[]) => void;
	onAssign: (singer: Singer, add: boolean) => void;
	onMakePlain: (name: string) => void;
}) {
	const { t } = useTranslation();
	const [adding, setAdding] = useState(false);
	const [name, setName] = useState("");
	const [roman, setRoman] = useState("");
	// The undo in a toast outlives this render.
	const latest = useRef({ singers, onChange });
	latest.current = { singers, onChange };

	const looks = {
		plain: t("transcription.singers.look.plain", "Plain"),
		italic: t("transcription.singers.look.italic", "Italic"),
		bold: t("transcription.singers.look.bold", "Bold"),
		boldItalic: t("transcription.singers.look.boldItalic", "Bold italic"),
	};

	const close = () => {
		setName("");
		setRoman("");
		setAdding(false);
	};

	const add = (event: FormEvent) => {
		event.preventDefault();
		const singer = { name: name.trim(), roman: roman.trim() };
		if (!singer.name) return;
		if (!singers.some((other) => other.name === singer.name))
			onChange([...singers, singer]);
		close();
	};

	const remove = (singer: Singer, index: number) => {
		onChange(singers.filter((other) => other !== singer));
		toast(({ closeToast }) => (
			<Flex align="center" justify="between" gap="3">
				<Text size="2">
					{t("transcription.singers.removed", "Removed {name}", {
						name: singer.name,
					})}
				</Text>
				<Button
					size="1"
					variant="soft"
					onClick={() => {
						const now = latest.current.singers;
						if (!now.some((other) => other.name === singer.name)) {
							const next = [...now];
							next.splice(Math.min(index, next.length), 0, singer);
							latest.current.onChange(next);
						}
						closeToast?.();
					}}
				>
					{t("transcription.singers.undo", "Undo")}
				</Button>
			</Flex>
		));
	};

	// Esc closes the form before anything else hears it.
	const onFormKeyDown = (event: KeyboardEvent) => {
		if (event.key !== "Escape") return;
		event.preventDefault();
		event.stopPropagation();
		close();
	};

	return (
		<section
			className={`${styles.panel} ${styles.singers}`}
			aria-labelledby="transcription-singers"
		>
			<Flex
				align="center"
				justify="between"
				gap="2"
				className={styles.panelHeader}
			>
				<Text id="transcription-singers" size="2" weight="medium">
					{t("transcription.singers.title", "Singers")}
				</Text>
				<Button
					size="1"
					variant="ghost"
					color="gray"
					aria-expanded={adding}
					onClick={() => (adding ? close() : setAdding(true))}
				>
					<AddRegular />
					{t("transcription.singers.add", "Add singer")}
				</Button>
			</Flex>
			<div className={styles.panelBody}>
				{singers.length === 0 ? (
					<>
						<Text as="div" size="1" color="gray" className={styles.hint}>
							{t(
								"transcription.singers.solo",
								"Only for songs with more than one singer. A solo song doesn't need it.",
							)}
						</Text>
						<ol className={styles.steps}>
							<li>
								<Text size="1" color="gray">
									{t("transcription.singers.step.add", "Add who sings")}
								</Text>
							</li>
							<li>
								<Text size="1" color="gray">
									{t(
										"transcription.singers.step.pick",
										"Put the cursor on a line, or select several",
									)}
								</Text>
							</li>
							<li>
								<Text size="1" color="gray">
									{keys[0]
										? t(
												"transcription.singers.step.giveKey",
												"Click their name, or press {key}",
												{ key: keys[0] },
											)
										: t("transcription.singers.step.give", "Click their name")}
								</Text>
							</li>
						</ol>
					</>
				) : (
					<Text as="div" size="1" color="gray" className={styles.hint}>
						{t(
							"transcription.singers.hint",
							"Click a name to give them the line under the cursor, or the lines you selected.",
						)}
					</Text>
				)}
				<ul className={styles.rows}>
					{singers.map((singer, index) => {
						const give = t(
							"transcription.singers.give",
							"Give {name} the selected lines",
							{ name: singer.name },
						);
						const also = t(
							"transcription.singers.also",
							"{name} sings these too, with whoever sings them already",
							{ name: singer.name },
						);
						const removeLabel = t(
							"transcription.singers.remove",
							"Remove {name} from the singers",
							{ name: singer.name },
						);
						return (
							<li key={singer.name} className={styles.singer}>
								{/* Keeps focus, and the selection, in the text. */}
								<button
									type="button"
									className={styles.singerName}
									title={give}
									aria-label={give}
									onMouseDown={(event) => event.preventDefault()}
									onClick={() => onAssign(singer, false)}
								>
									<Dots indices={[index]} />
									<span className={styles.nameStack}>
										<Text size="2" className={styles.cut}>
											{singer.name}
										</Text>
										{singerName(singer, "roman") !== singer.name && (
											<Text size="1" color="gray" className={styles.cut}>
												{singer.roman}
											</Text>
										)}
									</span>
								</button>
								{/* Always there: it is how a line gets a second singer. */}
								<Button
									size="1"
									variant="ghost"
									color="gray"
									className={styles.also}
									title={also}
									aria-label={also}
									onMouseDown={(event) => event.preventDefault()}
									onClick={() => onAssign(singer, true)}
								>
									<AddRegular />
									{t("transcription.singers.alsoLabel", "Also")}
								</Button>
								{keys[index] && (
									<Kbd size="1" className={styles.keyHint}>
										{keys[index]}
									</Kbd>
								)}
								{/* Its room is kept, so showing it doesn't cover the shortcut. */}
								<IconButton
									size="1"
									variant="ghost"
									color="gray"
									className={styles.remove}
									aria-label={removeLabel}
									title={removeLabel}
									onClick={() => remove(singer, index)}
								>
									<DismissRegular />
								</IconButton>
							</li>
						);
					})}
				</ul>
				{adding && (
					<form
						className={styles.addSinger}
						onSubmit={add}
						onKeyDown={onFormKeyDown}
					>
						<TextField.Root
							size="1"
							autoFocus
							value={name}
							onChange={(event) => setName(event.target.value)}
							placeholder={t("transcription.singers.name", "Name")}
							aria-label={t("transcription.singers.name", "Name")}
						/>
						<TextField.Root
							size="1"
							value={roman}
							onChange={(event) => setRoman(event.target.value)}
							placeholder={t(
								"transcription.singers.roman",
								"Romanized name (optional)",
							)}
							aria-label={t(
								"transcription.singers.roman",
								"Romanized name (optional)",
							)}
						/>
						<Flex gap="2" justify="end">
							<Button size="1" type="button" variant="soft" onClick={close}>
								{t("transcription.singers.cancel", "Cancel")}
							</Button>
							<Button size="1" type="submit" disabled={!name.trim()}>
								{t("transcription.singers.add", "Add singer")}
							</Button>
						</Flex>
					</form>
				)}
				{voices.length > 0 && (
					<div className={styles.voices}>
						<Text size="1" color="gray" weight="medium">
							{t("transcription.singers.voices", "In this section")}
						</Text>
						<ul className={styles.rows}>
							{voices.map((voice) => {
								const who = voice.names.join(" & ");
								const makePlain = t(
									"transcription.singers.makePlainLabel",
									"Make {name} the plain voice",
									{ name: who },
								);
								return (
									<li key={voice.style} className={styles.voice}>
										<Text
											size="1"
											className={styles.look}
											data-look={LOOKS[voice.style] ?? "plain"}
										>
											{looks[LOOKS[voice.style] ?? "plain"]}
										</Text>
										<Dots
											indices={voice.names.map((name) =>
												singers.findIndex(
													(s) => s.name === name || s.roman === name,
												),
											)}
										/>
										<Text size="2" className={styles.voiceName} title={who}>
											{who}
										</Text>
										{voice.style !== 0 && voice.names.length === 1 && (
											<div className={styles.actions}>
												<Button
													size="1"
													variant="ghost"
													color="gray"
													title={makePlain}
													aria-label={makePlain}
													onMouseDown={(event) => event.preventDefault()}
													onClick={() => onMakePlain(voice.names[0])}
												>
													{t("transcription.singers.makePlain", "Make plain")}
												</Button>
											</div>
										)}
									</li>
								);
							})}
						</ul>
					</div>
				)}
			</div>
		</section>
	);
}
