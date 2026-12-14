import { APP_VERSION } from "virtual:buildmeta";
import { DocumentTextRegular } from "@fluentui/react-icons";
import { Badge, Flex, SegmentedControl, Text } from "@radix-ui/themes";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useSetImmerAtom } from "jotai-immer";
import { type FC, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ActionTooltip } from "$/components/ActionTooltip";
import { BrandMark } from "$/components/BrandBand";
import WindowControls from "$/components/WindowControls";
import { cmdSwitchTranscribeMode } from "$/modules/keyboard/commands";
import { transcriptionModeEnabledAtom } from "$/modules/transcription/states";
import {
	keySwitchEditModeAtom,
	keySwitchPreviewModeAtom,
	keySwitchSyncModeAtom,
} from "$/states/keybindings.ts";
import {
	previousToolModeAtom,
	selectedLinesAtom,
	selectedWordsAtom,
	ToolMode,
	toolModeAtom,
} from "$/states/main.ts";
import { useKeyBindingAtom } from "$/utils/keybindings.ts";
import { isBetaVersion } from "$/utils/version-label.ts";
import { TopMenu } from "../TopMenu/index.tsx";
import styles from "./index.module.css";

/** Betas say so in the top bar, so screenshots and screen shares show it. */
const IS_BETA_BUILD = isBetaVersion(APP_VERSION);

/** Mounted only while the tab is on, so its key is free otherwise. */
function TranscribeModeShortcut({ run }: { run: () => void }) {
	useKeyBindingAtom(cmdSwitchTranscribeMode.atom, run, [run]);
	return null;
}

export const TitleBar: FC = () => {
	const [toolMode, setToolMode] = useAtom(toolModeAtom);
	const setPreviousToolMode = useSetAtom(previousToolModeAtom);
	const setSelectedLines = useSetImmerAtom(selectedLinesAtom);
	const setSelectedWords = useSetImmerAtom(selectedWordsAtom);
	const { t } = useTranslation();
	const switchMode = useCallback(
		(targetMode: ToolMode) => {
			if (targetMode === toolMode) return;
			setPreviousToolMode(toolMode);
			setToolMode(targetMode);
		},
		[toolMode, setToolMode, setPreviousToolMode],
	);

	const onSwitchEditMode = useCallback(() => {
		switchMode(ToolMode.Edit);
	}, [switchMode]);
	const onSwitchSyncMode = useCallback(() => {
		switchMode(ToolMode.Sync);
	}, [switchMode]);
	const onSwitchPreviewMode = useCallback(() => {
		switchMode(ToolMode.Preview);
	}, [switchMode]);

	useKeyBindingAtom(keySwitchEditModeAtom, onSwitchEditMode);
	useKeyBindingAtom(keySwitchSyncModeAtom, onSwitchSyncMode);
	useKeyBindingAtom(keySwitchPreviewModeAtom, onSwitchPreviewMode);
	const onSwitchTranscribeMode = useCallback(() => {
		switchMode(ToolMode.Transcribe);
	}, [switchMode]);

	// Turning the flag off while transcribing would leave no tab selected.
	const transcriptionEnabled = useAtomValue(transcriptionModeEnabledAtom);
	useEffect(() => {
		if (!transcriptionEnabled && toolMode === ToolMode.Transcribe)
			switchMode(ToolMode.Edit);
	}, [transcriptionEnabled, toolMode, switchMode]);

	return (
		<WindowControls
			startChildren={<TopMenu />}
			titleChildren={
				<>
					<SegmentedControl.Root
						value={toolMode}
						onValueChange={(v) => switchMode(v as ToolMode)}
						// size="1"
					>
						{/* The tooltip goes inside the item: wrapping the item itself
						    would break the control's active indicator. */}
						<SegmentedControl.Item value={ToolMode.Edit}>
							<ActionTooltip
								label={t("topBar.modeBtns.edit", "编辑")}
								description={t(
									"topBar.modeBtns.editDesc",
									"Type, split and mark up the lyrics.",
								)}
								shortcut={keySwitchEditModeAtom}
							>
								{t("topBar.modeBtns.edit", "编辑")}
							</ActionTooltip>
						</SegmentedControl.Item>
						<SegmentedControl.Item value={ToolMode.Sync}>
							<ActionTooltip
								label={t("topBar.modeBtns.sync", "打轴")}
								description={t(
									"topBar.modeBtns.syncDesc",
									"Time each word to the audio.",
								)}
								shortcut={keySwitchSyncModeAtom}
							>
								{t("topBar.modeBtns.sync", "打轴")}
							</ActionTooltip>
						</SegmentedControl.Item>
						<SegmentedControl.Item value={ToolMode.Preview}>
							<ActionTooltip
								label={t("topBar.modeBtns.preview", "预览")}
								description={t(
									"topBar.modeBtns.previewDesc",
									"Play the lyrics back the way listeners will see them.",
								)}
								shortcut={keySwitchPreviewModeAtom}
							>
								{t("topBar.modeBtns.preview", "预览")}
							</ActionTooltip>
						</SegmentedControl.Item>
					</SegmentedControl.Root>
					{/* Its own control, since it is a separate text, not a view of
					    the TTML. It takes no room, so the three above never move. */}
					{transcriptionEnabled && (
						<div className={styles.aside}>
							<TranscribeModeShortcut run={onSwitchTranscribeMode} />
							<SegmentedControl.Root
								value={toolMode}
								onValueChange={(v) => switchMode(v as ToolMode)}
							>
								<SegmentedControl.Item value={ToolMode.Transcribe}>
									<ActionTooltip
										label={t("transcription.modeBtn", "Transcribe")}
										description={t(
											"transcription.modeBtnDesc",
											"Type the lyrics as plain text while the song plays.",
										)}
										shortcut={cmdSwitchTranscribeMode.atom}
									>
										<span className={styles.asideLabel}>
											{t("transcription.modeBtn", "Transcribe")}
										</span>
										{/* Narrow windows only: the name stays for screen readers. */}
										<DocumentTextRegular
											aria-hidden
											className={styles.asideIcon}
										/>
									</ActionTooltip>
								</SegmentedControl.Item>
							</SegmentedControl.Root>
						</div>
					)}
				</>
			}
			endChildren={
				(IS_BETA_BUILD || !import.meta.env.TAURI_ENV_PLATFORM) && (
					<Flex align="center" gap="2" mr="2">
						{IS_BETA_BUILD && (
							<Badge variant="soft" radius="full">
								{t("topBar.betaBadge", "Beta")}
							</Badge>
						)}
						{!import.meta.env.TAURI_ENV_PLATFORM && (
							<Flex
								direction="column"
								align="end"
								justify="center"
								style={{ lineHeight: 1.2 }}
							>
								<Text
									style={{ color: "var(--accent-11)" }}
									wrap="nowrap"
									size="2"
									className={styles.lockup}
								>
									<BrandMark className={styles.lockupMark} />
									<span className={styles.title}>
										{t("topBar.appName", "TTML Tool")}
									</span>
								</Text>
							</Flex>
						)}
					</Flex>
				)
			}
			onSpacerClicked={() => {
				setSelectedLines((o) => o.clear());
				setSelectedWords((o) => o.clear());
			}}
		/>
	);
};
