import { AddRegular, DismissRegular } from "@fluentui/react-icons";
import {
	Button,
	Flex,
	IconButton,
	Kbd,
	Text,
	TextField,
} from "@radix-ui/themes";
import { type FormEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { singerName } from "../logic/singers";
import type { Singer } from "../logic/transcript-store";
import styles from "./TranscriptionWorkspace.module.css";

/**
 * Who sings in this song. Clicking one gives them the selection or the line,
 * which writes the section header and the formatting.
 */
export function Singers({
	singers,
	keys,
	onChange,
	onAssign,
}: {
	singers: readonly Singer[];
	/** The key bound for each of the first singers, or "" for none. */
	keys: readonly string[];
	onChange: (singers: Singer[]) => void;
	onAssign: (singer: Singer, add: boolean) => void;
}) {
	const { t } = useTranslation();
	const [adding, setAdding] = useState(false);
	const [name, setName] = useState("");
	const [roman, setRoman] = useState("");

	const add = (event: FormEvent) => {
		event.preventDefault();
		const singer = { name: name.trim(), roman: roman.trim() };
		if (!singer.name) return;
		if (!singers.some((other) => other.name === singer.name))
			onChange([...singers, singer]);
		setName("");
		setRoman("");
		setAdding(false);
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
					onClick={() => setAdding((open) => !open)}
				>
					<AddRegular />
					{t("transcription.singers.add", "Add singer")}
				</Button>
			</Flex>
			<div className={styles.panelBody}>
				{singers.length === 0 && !adding && (
					<Text as="div" size="1" color="gray" className={styles.hint}>
						{t(
							"transcription.singers.empty",
							"Add who sings to write section headers and formatting for you.",
						)}
					</Text>
				)}
				<ul className={styles.rows}>
					{singers.map((singer, index) => (
						<li key={singer.name} className={styles.singer}>
							{/* Keeps focus, and the selection, in the text. */}
							<button
								type="button"
								className={styles.singerName}
								title={t("transcription.singers.give", "{name} sings this", {
									name: singer.name,
								})}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => onAssign(singer, false)}
							>
								<Text size="2">{singer.name}</Text>
								{singerName(singer, "roman") !== singer.name && (
									<Text size="1" color="gray">
										{singer.roman}
									</Text>
								)}
							</button>
							{keys[index] && <Kbd size="1">{keys[index]}</Kbd>}
							<IconButton
								size="1"
								variant="ghost"
								color="gray"
								aria-label={t(
									"transcription.singers.also",
									"{name} also sings this",
									{ name: singer.name },
								)}
								title={t(
									"transcription.singers.also",
									"{name} also sings this",
									{ name: singer.name },
								)}
								onMouseDown={(event) => event.preventDefault()}
								onClick={() => onAssign(singer, true)}
							>
								<AddRegular />
							</IconButton>
							<IconButton
								size="1"
								variant="ghost"
								color="gray"
								aria-label={t("transcription.singers.remove", "Remove {name}", {
									name: singer.name,
								})}
								title={t("transcription.singers.remove", "Remove {name}", {
									name: singer.name,
								})}
								onClick={() =>
									onChange(singers.filter((other) => other !== singer))
								}
							>
								<DismissRegular />
							</IconButton>
						</li>
					))}
				</ul>
				{adding && (
					<form className={styles.addSinger} onSubmit={add}>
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
						<Button size="1" type="submit" disabled={!name.trim()}>
							{t("transcription.singers.add", "Add singer")}
						</Button>
					</form>
				)}
			</div>
		</section>
	);
}
