import { DismissRegular, MusicNote2Regular } from "@fluentui/react-icons";
import {
	Button,
	Dialog,
	Flex,
	IconButton,
	Text,
	Tooltip,
} from "@radix-ui/themes";
import { useAtom, useStore } from "jotai";
import { type FC, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type AudioTrackFiles, useLoadAudio } from "$/hooks/useLoadAudio";
import { useTrackLabels } from "$/modules/audio/hooks/useTrackLabels";
import {
	type AudioTrackId,
	audioTracksAtom,
	EXTRA_TRACK_IDS,
} from "$/modules/audio/states";
import { multiTrackImportDialogAtom } from "$/states/dialogs.ts";
import styles from "./MultiTrackImport.module.css";

const TRACK_IDS: AudioTrackId[] = ["song", ...EXTRA_TRACK_IDS];
const NO_FILES: AudioTrackFiles = {
	song: null,
	vocals: null,
	instrumental: null,
};

/** Loads a song together with its vocals-only and instrumental-only versions. */
export const MultiTrackImportDialog: FC = () => {
	const { t } = useTranslation();
	const store = useStore();
	const [open, setOpen] = useAtom(multiTrackImportDialogAtom);
	const [files, setFiles] = useState(NO_FILES);
	const { pickTrackFile, loadTracks } = useLoadAudio();
	const labels = useTrackLabels();

	// Start from what is loaded, so a vocal track can be added to an open song.
	useEffect(() => {
		if (!open) return;
		const loaded = store.get(audioTracksAtom);
		const fileOf = (track: AudioTrackId) => {
			const file = loaded[track]?.file;
			return file instanceof File ? file : null;
		};
		setFiles({
			song: fileOf("song"),
			vocals: fileOf("vocals"),
			instrumental: fileOf("instrumental"),
		});
	}, [open, store]);

	const setFile = (track: AudioTrackId, file: File | null) =>
		setFiles((previous) => ({ ...previous, [track]: file }));

	const removeLabel = t("audioPanel.removeTrack", "Remove track");

	return (
		<Dialog.Root open={open} onOpenChange={setOpen}>
			<Dialog.Content maxWidth="480px">
				<Dialog.Title>
					{t("audioPanel.multiTrack", "Multi-track import")}
				</Dialog.Title>
				<Dialog.Description size="2" color="gray" mb="4">
					{t(
						"audioPanel.multiTrackDescription",
						"Add the full song, then its vocals and instrumental if you have them. You can switch between them while you sync.",
					)}
				</Dialog.Description>
				<div className={styles.tracks}>
					{TRACK_IDS.map((track) => {
						const file = files[track];
						return (
							<div key={track} className={styles.track}>
								<MusicNote2Regular className={styles.icon} aria-hidden />
								<div className={styles.text}>
									<Text size="2" weight="medium">
										{labels[track]}
									</Text>
									<Text
										size="1"
										color="gray"
										className={styles.fileName}
										title={file?.name}
									>
										{file?.name ??
											t("audioPanel.noTrackFile", "No file chosen")}
									</Text>
								</div>
								{file && track !== "song" && (
									<Tooltip content={removeLabel}>
										<IconButton
											size="2"
											variant="ghost"
											color="gray"
											aria-label={`${removeLabel}: ${labels[track]}`}
											onClick={() => setFile(track, null)}
										>
											<DismissRegular />
										</IconButton>
									</Tooltip>
								)}
								<Button
									size="2"
									variant="soft"
									aria-label={`${
										file
											? t("audioPanel.replaceAudio", "Replace")
											: t("audioPanel.chooseTrackFile", "Choose file")
									}: ${labels[track]}`}
									onClick={async () => {
										const picked = await pickTrackFile();
										if (picked) setFile(track, picked);
									}}
								>
									{file
										? t("audioPanel.replaceAudio", "Replace")
										: t("audioPanel.chooseTrackFile", "Choose file")}
								</Button>
							</div>
						);
					})}
				</div>
				<Flex gap="3" justify="end" mt="4">
					<Dialog.Close>
						<Button variant="soft" color="gray">
							{t("common.cancel", "Cancel")}
						</Button>
					</Dialog.Close>
					<Button
						disabled={!files.song}
						onClick={() => {
							setOpen(false);
							void loadTracks(files);
						}}
					>
						{t("audioPanel.loadTracks", "Load tracks")}
					</Button>
				</Flex>
			</Dialog.Content>
		</Dialog.Root>
	);
};
