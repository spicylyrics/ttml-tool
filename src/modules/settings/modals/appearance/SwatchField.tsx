import { ArrowReset20Regular } from "@fluentui/react-icons";
import { IconButton, Slider, Text, TextField, Tooltip } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type {
	ColorSlot,
	NumberSlot,
} from "$/modules/settings/logic/appearance-slots";
import { resolveCssColor } from "$/modules/settings/logic/effective-color";
import styles from "./FineTune.module.css";

/** `#abc` or `abc123` to `#aabbcc`/`#abc123`, or undefined when it isn't a hex color. */
export function normalizeHex(text: string): string | undefined {
	const raw = text.trim().replace(/^#/, "").toLowerCase();
	if (/^[0-9a-f]{3}$/.test(raw))
		return `#${raw
			.split("")
			.map((digit) => digit + digit)
			.join("")}`;
	if (/^[0-9a-f]{6}$/.test(raw)) return `#${raw}`;
	return undefined;
}

const ResetButton = ({ onClick }: { onClick: () => void }) => {
	const { t } = useTranslation();
	const label = t(
		"settings.appearance.advanced.resetToDefault",
		"Reset to default",
	);
	return (
		<Tooltip content={label}>
			<IconButton
				size="1"
				variant="ghost"
				color="gray"
				onClick={onClick}
				aria-label={label}
				className={styles.reset}
			>
				<ArrowReset20Regular />
			</IconButton>
		</Tooltip>
	);
};

/**
 * One color override. Unset, it shows what the app paints right now (under
 * either look) and says "Default"; set, it shows the chosen color, its hex and
 * a reset button.
 */
export const SwatchField = ({
	slot,
	revision,
}: {
	slot: ColorSlot;
	/** Changes whenever the theme might paint the defaults differently. */
	revision: string;
}) => {
	const { t } = useTranslation();
	const [value, setValue] = useAtom(slot.atom);
	const rowRef = useRef<HTMLDivElement>(null);
	const [effective, setEffective] = useState<string | undefined>();
	const [draft, setDraft] = useState(value);
	const labelId = useId();
	const label = t(slot.labelKey, slot.label);
	const isSet = value !== "";

	useEffect(() => setDraft(value), [value]);

	// Read after the frame, once App has applied the new look and overrides.
	// biome-ignore lint/correctness/useExhaustiveDependencies: revision stands for the theme inputs the read depends on.
	useEffect(() => {
		const node = rowRef.current;
		if (!node) return;
		const frame = requestAnimationFrame(() => {
			setEffective(resolveCssColor(slot.fallback, node)?.hex);
		});
		return () => cancelAnimationFrame(frame);
	}, [slot, revision]);

	const shown = isSet ? value : effective;
	// Unset, the chip paints the slot's own fallback, so translucent defaults
	// (line highlights, selection) look as they do in the app.
	const chipPaint = isSet ? value : slot.fallback;
	const commitDraft = () => {
		if (draft.trim() === "") {
			setValue("");
			return;
		}
		const hex = normalizeHex(draft);
		if (hex) setValue(hex);
		else setDraft(value);
	};

	return (
		<div ref={rowRef} className={styles.row} data-set={isSet || undefined}>
			<div className={styles.rowText}>
				<Text id={labelId} size="2" className={styles.rowLabel}>
					{label}
				</Text>
			</div>
			<div className={styles.controls}>
				<label className={styles.chip} style={{ background: chipPaint }}>
					<input
						type="color"
						className={styles.colorInput}
						value={shown ?? "#000000"}
						onChange={(event) => setValue(event.target.value)}
						aria-labelledby={labelId}
					/>
				</label>
				<TextField.Root
					size="1"
					className={styles.hex}
					value={isSet ? draft : ""}
					placeholder={effective ?? ""}
					onChange={(event) => setDraft(event.target.value)}
					onBlur={commitDraft}
					// While there's an edit to revert, Escape reverts it instead of
					// closing the settings dialog.
					data-captures-escape={draft !== value ? "" : undefined}
					onKeyDown={(event) => {
						if (event.key === "Enter") commitDraft();
						if (event.key === "Escape" && draft !== value) setDraft(value);
					}}
					aria-label={`${label}: ${t("settings.appearance.swatch.hex", "Hex color")}`}
					spellCheck={false}
					autoComplete="off"
				/>
				<span className={styles.status}>
					{isSet ? (
						<ResetButton onClick={() => setValue("")} />
					) : (
						<Text size="1" color="gray">
							{t("settings.appearance.swatch.default", "Default")}
						</Text>
					)}
				</span>
			</div>
		</div>
	);
};

/** One size override. At its default value it says "Default"; otherwise it offers a reset. */
export const SlotSlider = ({ slot }: { slot: NumberSlot }) => {
	const { t } = useTranslation();
	const [value, setValue] = useAtom(slot.atom);
	const labelId = useId();
	const label = t(slot.labelKey, slot.label);
	const isSet = value !== slot.defaultValue;
	const sliderRef = useRef<HTMLSpanElement>(null);
	// Themes' Slider can't pass a name to its thumb, which is what gets focus.
	useEffect(() => {
		sliderRef.current
			?.querySelector('[role="slider"]')
			?.setAttribute("aria-labelledby", labelId);
	}, [labelId]);
	return (
		<div className={styles.row} data-set={isSet || undefined}>
			<div className={styles.rowText}>
				<Text id={labelId} size="2" className={styles.rowLabel}>
					{label}
				</Text>
			</div>
			<div className={styles.controls}>
				<Slider
					ref={sliderRef}
					size="1"
					className={styles.slider}
					min={slot.min}
					max={slot.max}
					step={slot.step}
					value={[value]}
					onValueChange={([next]) => setValue(next)}
				/>
				<Text size="1" className={styles.number}>
					{value}
					{slot.unit}
				</Text>
				<span className={styles.status}>
					{isSet ? (
						<ResetButton onClick={() => setValue(slot.defaultValue)} />
					) : (
						<Text size="1" color="gray">
							{t("settings.appearance.swatch.default", "Default")}
						</Text>
					)}
				</span>
			</div>
		</div>
	);
};
