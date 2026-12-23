import { useTranslation } from "react-i18next";
import type { AudioTrackId } from "$/modules/audio/states";

export function useTrackLabels(): Record<AudioTrackId, string> {
	const { t } = useTranslation();
	return {
		song: t("audioPanel.trackSong", "Song"),
		vocals: t("audioPanel.trackVocals", "Vocals"),
		instrumental: t("audioPanel.trackInstrumental", "Instrumental"),
	};
}
