import { MicFilled, MicRegular } from "@fluentui/react-icons";
import { IconButton } from "@radix-ui/themes";
import { useAtomValue } from "jotai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ActionTooltip } from "$/components/ActionTooltip";
import { audioEngine } from "$/modules/audio/audio-engine";
import { activeAudioTrackAtom, audioTracksAtom } from "$/modules/audio/states";
import { keyToggleVocalsAtom } from "$/states/keybindings.ts";

/** Hears the vocals on their own. Shown once the song has them. */
export const VocalsToggle: FC = () => {
	const { t } = useTranslation();
	const hasVocals = !!useAtomValue(audioTracksAtom).vocals;
	const on = useAtomValue(activeAudioTrackAtom) === "vocals";
	if (!hasVocals) return null;
	const label = t("audioPanel.vocalsOnly", "Vocals only");

	return (
		<ActionTooltip label={label} shortcut={keyToggleVocalsAtom} side="top">
			<IconButton
				my="2"
				variant={on ? "solid" : "soft"}
				aria-label={label}
				aria-pressed={on}
				onClick={() => audioEngine.toggleVocals()}
			>
				{on ? <MicFilled /> : <MicRegular />}
			</IconButton>
		</ActionTooltip>
	);
};
