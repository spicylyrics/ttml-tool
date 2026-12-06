import {
	Checkmark16Filled,
	Color16Regular,
	Desktop16Regular,
} from "@fluentui/react-icons";
import { Flex, Text, Tooltip } from "@radix-ui/themes";
import {
	type CSSProperties,
	type ReactNode,
	useId,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import {
	type AccentChoice,
	type AccentName,
	accentChoice,
	accentSwatches,
	accentUpdate,
} from "$/modules/settings/logic/accent-choice";
import { resolveCssColor } from "$/modules/settings/logic/effective-color";
import styles from "./Looks.module.css";
import type { AppearanceSectionState } from "./sectionState";

/** Near-black or white, whichever reads on the color. */
function inkFor(hex: string): string {
	const value = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
	if (Number.isNaN(value)) return "var(--gray-12)";
	const [r, g, b] = [value >> 16, (value >> 8) & 255, value & 255];
	const luma = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
	return luma > 0.6 ? "var(--black-a11)" : "var(--white-a12)";
}

const Swatch = ({
	label,
	fill,
	ink,
	selected,
	onSelect,
	children,
}: {
	label: string;
	fill: string;
	ink: string;
	selected: boolean;
	onSelect: () => void;
	children?: ReactNode;
}) => (
	<Tooltip content={label}>
		<button
			type="button"
			className={styles.swatch}
			style={{ "--swatch": fill, "--swatch-ink": ink } as CSSProperties}
			aria-label={label}
			aria-pressed={selected}
			onClick={onSelect}
		>
			{selected ? <Checkmark16Filled aria-hidden /> : children}
		</button>
	</Tooltip>
);

export const AccentRow = ({
	t,
	spicyLyricsDesign,
	accentColor,
	setAccentColor,
	useCustomAccent,
	setUseCustomAccent,
	customAccentColor,
	setCustomAccentColor,
	useSystemAccent,
	setUseSystemAccent,
	systemAccent,
	isDarkTheme,
}: Pick<
	AppearanceSectionState,
	| "t"
	| "spicyLyricsDesign"
	| "accentColor"
	| "setAccentColor"
	| "useCustomAccent"
	| "setUseCustomAccent"
	| "customAccentColor"
	| "setCustomAccentColor"
	| "useSystemAccent"
	| "setUseSystemAccent"
	| "systemAccent"
	| "isDarkTheme"
>) => {
	const titleId = useId();
	const names = accentSwatches(accentColor);
	const namesKey = names.join();
	// Swatches are read from the dark scale, the one the design paints, so a
	// color saved in one system mode still matches in the other.
	const darkScale = useRef<HTMLDivElement>(null);
	const [hexes, setHexes] = useState<Partial<Record<AccentName, string>>>({});
	useLayoutEffect(() => {
		const scope = darkScale.current;
		if (!scope) return;
		const next: Partial<Record<AccentName, string>> = {};
		for (const name of namesKey.split(",") as AccentName[]) {
			const hex = resolveCssColor(`var(--${name}-9)`, scope)?.hex;
			if (hex) next[name] = hex;
		}
		setHexes(next);
	}, [namesKey]);
	const swatchHex = (name: AccentName) => hexes[name] ?? null;

	const systemShade = systemAccent
		? isDarkTheme
			? systemAccent.onDark
			: systemAccent.onLight
		: null;
	const choice = accentChoice(
		{
			spicyLyricsDesign,
			accentColor,
			useCustomAccent,
			customAccentColor,
			useSystemAccent,
			systemAccentAvailable: !!systemShade,
		},
		swatchHex,
	);

	const choose = (next: AccentChoice | { kind: "custom"; hex: string }) => {
		const update = accentUpdate(next, spicyLyricsDesign, swatchHex);
		if (!update) return;
		if (update.accentColor !== undefined) setAccentColor(update.accentColor);
		if (update.customAccentColor !== undefined)
			setCustomAccentColor(update.customAccentColor);
		if (update.useSystemAccent !== undefined)
			setUseSystemAccent(update.useSystemAccent);
		if (update.useCustomAccent !== undefined)
			setUseCustomAccent(update.useCustomAccent);
	};

	const nameOf = (name: AccentName) =>
		t(`settings.appearance.accentNames.${name}`, name);
	const customLabel = t(
		"settings.appearance.useCustomAccent",
		"Custom accent color",
	);
	const customSelected = choice.kind === "custom";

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
					{t("settings.appearance.groups.accent", "Accent color")}
				</Text>
				<div className={styles.swatches} role="group" aria-labelledby={titleId}>
					<div ref={darkScale} className="dark" hidden />
					{spicyLyricsDesign && (
						<Swatch
							label={t("settings.appearance.swatch.default", "Default")}
							fill="var(--sl-lavender)"
							ink="var(--sl-primary-ink)"
							selected={choice.kind === "default"}
							onSelect={() => choose({ kind: "default" })}
						/>
					)}
					{systemShade && (
						<Swatch
							label={t(
								"settings.appearance.useSystemAccent",
								"Follow the system accent",
							)}
							fill={systemShade}
							ink={inkFor(systemShade)}
							selected={choice.kind === "system"}
							onSelect={() => choose({ kind: "system" })}
						>
							<Desktop16Regular aria-hidden />
						</Swatch>
					)}
					{(spicyLyricsDesign || systemShade) && (
						<span className={styles.swatchDivider} aria-hidden />
					)}
					{names.map((name) => (
						<Swatch
							key={name}
							label={nameOf(name)}
							fill={`var(--${name}-9)`}
							ink={`var(--${name}-contrast)`}
							selected={choice.kind === "named" && choice.name === name}
							onSelect={() => choose({ kind: "named", name })}
						/>
					))}
					<span className={styles.swatchDivider} aria-hidden />
					<Tooltip content={customLabel}>
						<label
							className={`${styles.swatch} ${customSelected ? "" : styles.swatchEmpty}`}
							data-selected={customSelected || undefined}
							style={
								customSelected
									? ({
											"--swatch": customAccentColor,
											"--swatch-ink": inkFor(customAccentColor),
										} as CSSProperties)
									: undefined
							}
						>
							{customSelected ? (
								<Checkmark16Filled aria-hidden />
							) : (
								<Color16Regular aria-hidden />
							)}
							<input
								type="color"
								className={styles.swatchInput}
								aria-label={
									customSelected
										? `${customLabel}: ${customAccentColor.toUpperCase()}`
										: customLabel
								}
								value={customAccentColor}
								onChange={(event) =>
									choose({ kind: "custom", hex: event.target.value })
								}
							/>
						</label>
					</Tooltip>
				</div>
			</section>
		</Flex>
	);
};
