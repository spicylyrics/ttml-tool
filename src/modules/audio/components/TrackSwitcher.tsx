import { Button, Flex } from "@radix-ui/themes";
import { useAtomValue } from "jotai";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { audioEngine } from "$/modules/audio/audio-engine";
import { useTrackLabels } from "$/modules/audio/hooks/useTrackLabels";
import {
	type AudioTrackId,
	activeAudioTrackAtom,
	audioTracksAtom,
	EXTRA_TRACK_IDS,
} from "$/modules/audio/states";

/**
 * Picks which loaded track plays; hidden until multi-track import adds one.
 * Plain buttons rather than a radio group, whose arrow keys would also seek.
 */
export const TrackSwitcher: FC = () => {
	const { t } = useTranslation();
	const labels = useTrackLabels();
	const tracks = useAtomValue(audioTracksAtom);
	const active = useAtomValue(activeAudioTrackAtom);
	const extras = EXTRA_TRACK_IDS.filter((track) => tracks[track]);
	if (extras.length === 0) return null;
	const loaded: AudioTrackId[] = ["song", ...extras];

	return (
		<Flex
			role="group"
			aria-label={t("audioPanel.trackSwitcher", "Audio track")}
			gap="1"
			flexShrink="0"
		>
			{loaded.map((track) => (
				<Button
					key={track}
					size="1"
					variant={track === active ? "solid" : "soft"}
					color={track === active ? undefined : "gray"}
					aria-pressed={track === active}
					onClick={() => audioEngine.selectTrack(track)}
				>
					{labels[track]}
				</Button>
			))}
		</Flex>
	);
};
