import { Button, Dialog, Flex } from "@radix-ui/themes";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { createProjectPromptAtom } from "$/modules/project/folder-project/state";
import { whichIsVocalsDialogAtom } from "$/states/dialogs";
import styles from "./which-is-vocals.module.css";

/**
 * Asks which audio file is the vocals when the names don't say: one of two
 * opened together, or one opened alone that is as long as the loaded song.
 */
export const WhichIsVocalsDialog = () => {
	const [{ open, files, onPick, onReplace }, setState] = useAtom(
		whichIsVocalsDialogAtom,
	);
	// Lyrics opened alongside can bring up this prompt first. One at a time.
	const waiting = useAtomValue(createProjectPromptAtom);
	const { t } = useTranslation();
	// The files stay, so their names don't vanish while the dialog closes.
	const close = () => setState((state) => ({ ...state, open: false }));
	const cancel = (
		<Button variant="soft" color="gray" onClick={close}>
			{t("common.cancel", "Cancel")}
		</Button>
	);

	return (
		<Dialog.Root
			open={open && !waiting}
			onOpenChange={(next) => {
				if (!next) close();
			}}
		>
			<Dialog.Content maxWidth="460px">
				<Dialog.Title>
					{onReplace
						? t("dialog.whichIsVocals.oneTitle", "Is this the vocals?")
						: t("dialog.whichIsVocals.title", "Which one is the vocals?")}
				</Dialog.Title>
				<Dialog.Description size="2" color="gray" className={styles.names}>
					{onReplace
						? t(
								"dialog.whichIsVocals.oneDescription",
								"{name} is as long as the open song.",
								{ name: files[0]?.name },
							)
						: t(
								"dialog.whichIsVocals.description",
								"The other file is loaded as the song.",
							)}
				</Dialog.Description>
				{onReplace ? (
					<Flex gap="3" mt="4" justify="end" wrap="wrap">
						{cancel}
						<Button
							variant="soft"
							onClick={() => {
								close();
								onReplace();
							}}
						>
							{t("dialog.whichIsVocals.replace", "Replace the song")}
						</Button>
						<Button
							onClick={() => {
								close();
								onPick?.(files[0]);
							}}
						>
							{t("dialog.whichIsVocals.add", "Add as vocals")}
						</Button>
					</Flex>
				) : (
					<>
						<Flex direction="column" gap="2" mt="4">
							{files.map((file, index) => (
								<Button
									// Two folders can hold files with the same name.
									key={`${index}-${file.name}`}
									className={styles.file}
									variant="surface"
									color="gray"
									onClick={() => {
										close();
										onPick?.(file);
									}}
								>
									{file.name}
								</Button>
							))}
						</Flex>
						<Flex mt="4" justify="end">
							{cancel}
						</Flex>
					</>
				)}
			</Dialog.Content>
		</Dialog.Root>
	);
};
