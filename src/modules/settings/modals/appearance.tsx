import { ChevronDown20Regular } from "@fluentui/react-icons";
import { Flex, Text } from "@radix-ui/themes";
import { Collapsible } from "radix-ui";
import { type ReactNode, useId, useState } from "react";
import { LogoColorSection } from "$/modules/logo-color/LogoColorSection";
import { AppearanceEditorMode } from "$/modules/settings/states/index.ts";
import { AccentRow } from "./appearance/AccentRow";
import { BackgroundSection } from "./appearance/BackgroundSection";
import { EffectsSection } from "./appearance/EffectsSection";
import fineTuneStyles from "./appearance/FineTune.module.css";
import { FineTuneSection } from "./appearance/FineTuneSection";
import { FontSection } from "./appearance/FontSection";
import { InterfaceScaleSection } from "./appearance/InterfaceScaleSection";
import styles from "./appearance/Looks.module.css";
import { LooksRow } from "./appearance/LooksRow";
import { createPresetActions } from "./appearance/presetActions";
import { ResetThemeSection } from "./appearance/ResetThemeSection";
import { useAppearanceSettings } from "./appearance/useAppearanceSettings";

const Row = ({ title, children }: { title: string; children: ReactNode }) => {
	const id = useId();
	return (
		<Flex direction="column" gap="2" asChild>
			<section aria-labelledby={id}>
				<Text
					id={id}
					as="div"
					size="2"
					weight="medium"
					className={styles.rowTitle}
				>
					{title}
				</Text>
				{children}
			</section>
		</Flex>
	);
};

/**
 * People come here to change the whole look, the accent, the background or
 * the font, so those four are the page. Everything else waits under More.
 */
export const SettingsAppearanceTab = () => {
	const settings = useAppearanceSettings();
	const state = { ...settings, ...createPresetActions(settings) };
	const { t } = state;
	// Starts open for people who keep Fine-tune open, so it isn't hidden from them.
	const [moreOpen, setMoreOpen] = useState(
		state.editorMode === AppearanceEditorMode.Advanced,
	);

	return (
		<Flex direction="column" gap="5">
			<LooksRow {...state} />
			<AccentRow {...state} />
			<Row title={t("settings.appearance.background", "Background")}>
				<BackgroundSection {...state} />
			</Row>
			<Row title={t("settings.appearance.font", "Application font")}>
				<FontSection {...state} />
			</Row>

			<Collapsible.Root
				open={moreOpen}
				onOpenChange={setMoreOpen}
				className={styles.more}
			>
				<Collapsible.Trigger className={fineTuneStyles.trigger}>
					<Text size="2" weight="medium" className={styles.rowTitle}>
						{t("settings.appearance.groups.more", "More")}
					</Text>
					<ChevronDown20Regular
						className={fineTuneStyles.chevron}
						aria-hidden
					/>
				</Collapsible.Trigger>
				<Collapsible.Content>
					<Flex direction="column" gap="3" pt="4">
						<EffectsSection {...state} />
						<LogoColorSection />
						<InterfaceScaleSection {...state} />
						<FineTuneSection {...state} />
						<ResetThemeSection {...state} />
					</Flex>
				</Collapsible.Content>
			</Collapsible.Root>
		</Flex>
	);
};
