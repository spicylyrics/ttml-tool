import { LayerFilled, LayerRegular } from "@fluentui/react-icons";
import { IconButton, Tooltip } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { spectrogramLanesEnabledAtom } from "../states/lanes";

/** Side bar toggle for giving overlapping lines their own rows. */
export function SpectrogramLaneToggle() {
	const { t } = useTranslation();
	const [enabled, setEnabled] = useAtom(spectrogramLanesEnabledAtom);
	const label = t("spectrogramLanes.toggle", "Separate overlapping lines");
	return (
		<Tooltip content={label} side="left">
			<IconButton
				variant={enabled ? "solid" : "outline"}
				onClick={() => setEnabled((prev) => !prev)}
				aria-label={label}
				aria-pressed={enabled}
			>
				{enabled ? <LayerFilled /> : <LayerRegular />}
			</IconButton>
		</Tooltip>
	);
}
