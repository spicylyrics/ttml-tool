import { ArrowHookUpLeft20Regular } from "@fluentui/react-icons";
import { Flex, IconButton, Slider, Text } from "@radix-ui/themes";
import { useEffect, useId, useRef } from "react";
import type { AppearanceSectionState } from "./sectionState";

/** A labeled slider with its value and a reset to the default. */
export const SliderRow = ({
	label,
	value,
	display,
	defaultValue,
	min,
	max,
	step,
	onChange,
	note,
	t,
}: {
	label: string;
	value: number;
	display: string;
	defaultValue: number;
	min: number;
	max: number;
	step: number;
	onChange: (value: number) => void;
	note?: string;
	t: AppearanceSectionState["t"];
}) => {
	const labelId = useId();
	const noteId = useId();
	const sliderRef = useRef<HTMLSpanElement>(null);
	// Themes' Slider can't pass a name to its thumb, which is what gets focus.
	useEffect(() => {
		const thumb = sliderRef.current?.querySelector('[role="slider"]');
		thumb?.setAttribute("aria-labelledby", labelId);
		if (note) thumb?.setAttribute("aria-describedby", noteId);
		else thumb?.removeAttribute("aria-describedby");
	}, [labelId, noteId, note]);

	return (
		<Flex direction="column" gap="2">
			<Flex align="center" justify="between" gap="2">
				<Text id={labelId} size="2">
					{label}
				</Text>
				<Flex align="center" gap="2">
					<Text
						size="1"
						color="gray"
						style={{ fontVariantNumeric: "tabular-nums" }}
					>
						{display}
					</Text>
					{/* Kept in place while disabled, so the value never jumps. */}
					<IconButton
						variant="ghost"
						size="1"
						color="gray"
						disabled={value === defaultValue}
						aria-label={`${label}: ${t("settings.appearance.advanced.resetToDefault", "Reset to default")}`}
						onClick={() => onChange(defaultValue)}
					>
						<ArrowHookUpLeft20Regular />
					</IconButton>
				</Flex>
			</Flex>
			<Slider
				ref={sliderRef}
				size="1"
				min={min}
				max={max}
				step={step}
				value={[value]}
				onValueChange={([next]) => onChange(next)}
			/>
			{note && (
				<Text id={noteId} size="1" color="orange">
					{note}
				</Text>
			)}
		</Flex>
	);
};
