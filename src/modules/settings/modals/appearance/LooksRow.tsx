import {
	Add16Regular,
	Checkmark16Filled,
	MoreHorizontal16Regular,
} from "@fluentui/react-icons";
import {
	Button,
	DropdownMenu,
	Flex,
	IconButton,
	Text,
	TextField,
} from "@radix-ui/themes";
import { useSetAtom } from "jotai";
import { type ReactNode, useId, useState } from "react";
import { toast } from "react-toastify";
import {
	BUILT_IN_LOOKS,
	type BuiltInLook,
	builtInLookSettings,
	findActiveLook,
} from "$/modules/settings/logic/appearance-looks";
import { COLOR_SLOT_IDS } from "$/modules/settings/logic/appearance-slots";
import type { AppearancePreset } from "$/modules/settings/states";
import { confirmDialogAtom } from "$/states/dialogs";
import { switchWithCrossFade } from "./designSwitch";
import { LookPreview, previewAccent } from "./LookPreview";
import styles from "./Looks.module.css";
import { capturePresetSettings } from "./presetSettings";
import type { AppearanceSectionState } from "./sectionState";

/** "Spicy Lyrics" is the product's name, so it isn't translated. */
const SPICY_LYRICS = "Spicy Lyrics";

const TileName = ({ name, active }: { name: string; active: boolean }) => (
	<Text
		size="2"
		weight={active ? "medium" : "regular"}
		className={styles.tileName}
	>
		<span>{name}</span>
		{active && <Checkmark16Filled aria-hidden />}
	</Text>
);

/** A one-line name editor for saving or renaming a preset. Enter saves, Escape cancels. */
const NameField = ({
	initial,
	label,
	placeholder,
	onSubmit,
	onCancel,
}: {
	initial: string;
	label: string;
	placeholder: string;
	onSubmit: (name: string) => void;
	onCancel: () => void;
}) => {
	const [value, setValue] = useState(initial);
	return (
		<TextField.Root
			className={styles.nameField}
			autoFocus
			data-captures-escape=""
			aria-label={label}
			placeholder={placeholder}
			value={value}
			onChange={(event) => setValue(event.target.value)}
			onKeyDown={(event) => {
				if (event.key === "Enter" && value.trim()) {
					event.preventDefault();
					onSubmit(value.trim());
				} else if (event.key === "Escape") {
					// data-captures-escape keeps the settings dialog open.
					onCancel();
				}
			}}
			onBlur={onCancel}
		/>
	);
};

export const LooksRow = (state: AppearanceSectionState) => {
	const {
		t,
		presets,
		setPresets,
		slotValues,
		spicyLyricsDesign,
		legacyDarkTheme,
		handleLoadPreset,
		handleSavePreset,
	} = state;
	const setConfirmDialog = useSetAtom(confirmDialogAtom);
	const titleId = useId();
	const [saving, setSaving] = useState(false);
	const [renaming, setRenaming] = useState<string | null>(null);

	const current = capturePresetSettings({ ...state, ...slotValues });
	const colorSlots = Object.fromEntries(
		COLOR_SLOT_IDS.map((id) => [id, slotValues[id]]),
	) as Record<(typeof COLOR_SLOT_IDS)[number], string>;
	const active = findActiveLook(
		{ spicyLyricsDesign, legacyDarkTheme, colorSlots },
		presets,
		current,
	);

	/**
	 * Applies through the preset loader, offering Undo instead of a confirm:
	 * a look replaces every color override, which is easy to regret.
	 */
	const apply = (settings: AppearancePreset["settings"], name: string) => {
		const before = current;
		const load = () => {
			void handleLoadPreset({ id: "", name, settings });
		};
		if (
			settings.spicyLyricsDesign !== undefined &&
			settings.spicyLyricsDesign !== spicyLyricsDesign
		)
			switchWithCrossFade(load);
		else load();
		toast(
			({ closeToast }) => (
				<Flex align="center" justify="between" gap="3">
					<Text size="2">
						{t("settings.appearance.looks.applied", {
							defaultValue: "Applied {name}",
							name,
						})}
					</Text>
					<Button
						size="1"
						variant="soft"
						onClick={() => {
							const undo = () => {
								void handleLoadPreset({ id: "", name, settings: before });
							};
							if (before.spicyLyricsDesign !== settings.spicyLyricsDesign)
								switchWithCrossFade(undo);
							else undo();
							closeToast?.();
						}}
					>
						{t("topBar.menu.undo", "Undo")}
					</Button>
				</Flex>
			),
			{ toastId: "appearance-look-applied" },
		);
	};

	const lookName = (look: BuiltInLook) =>
		look.id === "spicy-lyrics"
			? SPICY_LYRICS
			: t("settings.appearance.looks.classic", "Classic");

	const tile = (
		key: string,
		isActive: boolean,
		preview: ReactNode,
		name: string,
		onClick: () => void,
		extra?: ReactNode,
	) => (
		<div key={key} className={styles.tile} data-active={isActive || undefined}>
			<button
				type="button"
				className={styles.tileButton}
				aria-pressed={isActive}
				onClick={onClick}
			>
				{preview}
				<TileName name={name} active={isActive} />
			</button>
			{extra}
		</div>
	);

	const namePlaceholder = t(
		"settings.appearance.looks.namePlaceholder",
		"Name",
	);

	return (
		<Flex direction="column" gap="2" asChild>
			<section aria-labelledby={titleId}>
				<Text
					id={titleId}
					as="div"
					size="2"
					weight="medium"
					className={styles.rowTitle}
				>
					{t("settings.appearance.groups.look", "Look")}
				</Text>
				<div className={styles.looks}>
					<div className={styles.lookTiles}>
						{BUILT_IN_LOOKS.map((look) =>
							tile(
								look.id,
								active.kind === "builtIn" && active.id === look.id,
								<LookPreview
									design={look.spicyLyricsDesign}
									accent={previewAccent({
										...current,
										spicyLyricsDesign: look.spicyLyricsDesign,
									})}
								/>,
								lookName(look),
								() => apply(builtInLookSettings(look), lookName(look)),
								look.id === "classic" ? (
									<Text size="1" className={styles.tileDetail}>
										{t(
											"settings.appearance.looks.followsSystem",
											"Follows your system",
										)}
									</Text>
								) : undefined,
							),
						)}
						{active.kind === "custom" && (
							<div className={styles.tile} data-active="">
								<LookPreview
									design={spicyLyricsDesign}
									accent={previewAccent(current)}
								/>
								<TileName
									name={t("settings.appearance.looks.custom", "Custom")}
									active
								/>
							</div>
						)}
					</div>

					<div
						className={styles.lookGroup}
						role="group"
						aria-label={t("settings.appearance.looks.yours", "Yours")}
					>
						<Text size="1" className={styles.groupCaption} aria-hidden>
							{t("settings.appearance.looks.yours", "Yours")}
						</Text>
						<div className={styles.lookTiles}>
							{presets.map((preset) => {
								const isActive =
									active.kind === "preset" && active.id === preset.id;
								if (renaming === preset.id)
									return (
										<div key={preset.id} className={styles.tile}>
											<NameField
												initial={preset.name}
												label={t("sectionEditing.rename", "Rename")}
												placeholder={namePlaceholder}
												onSubmit={(name) => {
													setPresets(
														presets.map((p) =>
															p.id === preset.id ? { ...p, name } : p,
														),
													);
													setRenaming(null);
												}}
												onCancel={() => setRenaming(null)}
											/>
										</div>
									);
								return tile(
									preset.id,
									isActive,
									<LookPreview
										design={preset.settings.spicyLyricsDesign !== false}
										accent={previewAccent(preset.settings)}
									/>,
									preset.name,
									() => apply(preset.settings, preset.name),
									<div className={styles.tileMenu}>
										<DropdownMenu.Root>
											<DropdownMenu.Trigger>
												<IconButton
													size="1"
													variant="soft"
													color="gray"
													aria-label={t("settings.appearance.looks.options", {
														defaultValue: "Options for {name}",
														name: preset.name,
													})}
												>
													<MoreHorizontal16Regular />
												</IconButton>
											</DropdownMenu.Trigger>
											<DropdownMenu.Content size="1">
												<DropdownMenu.Item
													onSelect={() => setRenaming(preset.id)}
												>
													{t("sectionEditing.rename", "Rename")}
												</DropdownMenu.Item>
												<DropdownMenu.Item
													color="red"
													onSelect={() =>
														setConfirmDialog({
															open: true,
															title: t("confirmDialog.delete.title", {
																name: preset.name,
																defaultValue: 'Delete "{name}"?',
															}),
															description: t(
																"confirmDialog.delete.description",
																"This can't be undone.",
															),
															confirmText: t(
																"confirmDialog.delete.confirm",
																"Delete",
															),
															destructive: true,
															onConfirm: () =>
																setPresets(
																	presets.filter((p) => p.id !== preset.id),
																),
														})
													}
												>
													{t(
														"settings.appearance.presets.delete",
														"Delete preset",
													)}
												</DropdownMenu.Item>
											</DropdownMenu.Content>
										</DropdownMenu.Root>
									</div>,
								);
							})}
							{saving ? (
								<div className={styles.tile}>
									<NameField
										initial=""
										label={t(
											"settings.appearance.presets.save",
											"Save current",
										)}
										placeholder={namePlaceholder}
										onSubmit={(name) => {
											handleSavePreset(name);
											setSaving(false);
										}}
										onCancel={() => setSaving(false)}
									/>
								</div>
							) : (
								<button
									type="button"
									className={`${styles.tile} ${styles.tileButton} ${styles.addTile}`}
									onClick={() => setSaving(true)}
								>
									<Add16Regular aria-hidden />
									<Text size="2">
										{t("settings.appearance.presets.save", "Save current")}
									</Text>
								</button>
							)}
						</div>
					</div>
				</div>
			</section>
		</Flex>
	);
};
