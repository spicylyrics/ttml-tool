import {
	ArrowReset20Regular,
	ChevronDown20Regular,
} from "@fluentui/react-icons";
import { Button, Card, Flex, Separator, Switch, Text } from "@radix-ui/themes";
import { Collapsible } from "radix-ui";
import { useId } from "react";
import {
	type AppearanceSlotGroup,
	COLOR_SLOT_IDS,
	COLOR_SLOTS,
	type ColorSlot,
	NUMBER_SLOT_IDS,
	NUMBER_SLOTS,
	type NumberSlot,
} from "$/modules/settings/logic/appearance-slots";
import { AppearanceEditorMode } from "$/modules/settings/states/index.ts";
import styles from "./FineTune.module.css";
import { LayoutSection } from "./LayoutSection";
import { resetAdvancedOverrides } from "./resetAppearance";
import { SlotSlider, SwatchField } from "./SwatchField";
import type { AppearanceSectionState } from "./sectionState";

const GROUPS: { id: AppearanceSlotGroup; key: string; label: string }[] = [
	{ id: "text", key: "settings.appearance.groups.text", label: "Text" },
	{ id: "editor", key: "settings.appearance.groups.editor", label: "Editor" },
	{
		id: "playback",
		key: "settings.appearance.groups.playback",
		label: "Playback",
	},
	{ id: "window", key: "settings.appearance.groups.window", label: "Window" },
];

const colorSlotsIn = (group: AppearanceSlotGroup) =>
	COLOR_SLOT_IDS.map(
		(id) => [id, COLOR_SLOTS[id] as ColorSlot] as const,
	).filter(([, slot]) => slot.group === group);
const numberSlotsIn = (group: AppearanceSlotGroup) =>
	NUMBER_SLOT_IDS.map(
		(id) => [id, NUMBER_SLOTS[id] as NumberSlot] as const,
	).filter(([, slot]) => slot.group === group);

const SwitchRow = ({
	label,
	description,
	checked,
	onCheckedChange,
	disabled,
}: {
	label: string;
	description: string;
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	disabled?: boolean;
}) => {
	const id = useId();
	return (
		<Flex align="center" justify="between" gap="3" py="1">
			<Flex direction="column" gap="1">
				<Text as="label" htmlFor={id} size="2">
					{label}
				</Text>
				<Text size="1" color="gray">
					{description}
				</Text>
			</Flex>
			<Switch
				id={id}
				checked={checked}
				onCheckedChange={onCheckedChange}
				disabled={disabled}
			/>
		</Flex>
	);
};

/**
 * Every color and size override, grouped by the part of the app it changes.
 * Closed by default; whether it's open is remembered in the old editor-mode
 * setting, so people who used Advanced find it open.
 */
export const FineTuneSection = (state: AppearanceSectionState) => {
	const {
		t,
		store,
		editorMode,
		setEditorMode,
		slotValues,
		spicyLyricsDesign,
		legacyDarkTheme,
		setLegacyDarkTheme,
	} = state;
	const open = editorMode === AppearanceEditorMode.Advanced;
	// Anything that can change what an unset slot paints.
	const revision = JSON.stringify([
		slotValues,
		spicyLyricsDesign,
		legacyDarkTheme,
		state.accentColor,
		state.useCustomAccent,
		state.customAccentColor,
		state.useSystemAccent,
		state.systemAccent,
		state.isDarkTheme,
	]);

	return (
		<Card>
			<Collapsible.Root
				open={open}
				onOpenChange={(next) =>
					setEditorMode(
						next ? AppearanceEditorMode.Advanced : AppearanceEditorMode.Basic,
					)
				}
			>
				<Collapsible.Trigger className={styles.trigger}>
					<Flex direction="column" gap="1" flexGrow="1">
						<Text size="3" weight="medium">
							{t("settings.appearance.groups.fineTune", "Fine-tune")}
						</Text>
						<Text size="1" color="gray">
							{t(
								"settings.appearance.groups.fineTuneDesc",
								"Colors and sizes for each part of the app",
							)}
						</Text>
					</Flex>
					<ChevronDown20Regular className={styles.chevron} aria-hidden />
				</Collapsible.Trigger>
				<Collapsible.Content>
					<Flex direction="column" gap="4" pt="4">
						{GROUPS.map((group) => {
							const colors = colorSlotsIn(group.id);
							const numbers = numberSlotsIn(group.id);
							return (
								<Flex key={group.id} direction="column" gap="2">
									<Separator size="4" />
									<Text size="2" weight="medium" className={styles.groupTitle}>
										{t(group.key, group.label)}
									</Text>
									<div className={styles.grid}>
										{colors.map(([id, slot]) => (
											<SwatchField key={id} slot={slot} revision={revision} />
										))}
										{numbers.map(([id, slot]) => (
											<SlotSlider key={id} slot={slot} />
										))}
									</div>
									{group.id === "window" && (
										<SwitchRow
											label={t(
												"settings.appearance.advanced.legacyDarkTheme",
												"Classic dark theme",
											)}
											description={
												spicyLyricsDesign
													? t(
															"settings.appearance.design.legacyDarkThemeNote",
															"Has no effect while the Spicy Lyrics design is on.",
														)
													: t(
															"settings.appearance.advanced.legacyDarkThemeDesc",
															"Use the lighter dark palette from before the Intonated Black redesign.",
														)
											}
											checked={legacyDarkTheme}
											onCheckedChange={setLegacyDarkTheme}
											disabled={spicyLyricsDesign}
										/>
									)}
								</Flex>
							);
						})}
						<Separator size="4" />
						<LayoutSection {...state} />
						<Separator size="4" />
						<Flex justify="end">
							<Button
								variant="soft"
								color="gray"
								onClick={() => resetAdvancedOverrides(store.set)}
							>
								<ArrowReset20Regular />
								{t(
									"settings.appearance.groups.resetFineTune",
									"Reset fine-tune",
								)}
							</Button>
						</Flex>
					</Flex>
				</Collapsible.Content>
			</Collapsible.Root>
		</Card>
	);
};
