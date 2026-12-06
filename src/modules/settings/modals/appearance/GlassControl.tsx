import { Flex, Slider, Text } from "@radix-ui/themes";
import { useAtomValue } from "jotai";
import { useEffect, useId, useRef } from "react";
import { MAX_GLASS_BLUR } from "$/modules/settings/logic/glass-blur";
import { glassBlurAppliesAtom } from "$/modules/settings/states/backdrop";
import { liteEffectsAtom } from "$/modules/settings/states/index.ts";
import type { AppearanceSectionState } from "./sectionState";

/**
 * Glass intensity, next to the background it blurs. Under the Spicy Lyrics
 * design panels are solid until a custom background is set, and Lighter
 * effects drop blur everywhere, so the slider says why when it does nothing.
 */
export const GlassControl = ({
	glassBlur,
	setGlassBlur,
	t,
}: Pick<AppearanceSectionState, "glassBlur" | "setGlassBlur" | "t">) => {
	const applies = useAtomValue(glassBlurAppliesAtom);
	const lite = useAtomValue(liteEffectsAtom);
	const labelId = useId();
	const noteId = useId();
	const sliderRef = useRef<HTMLSpanElement>(null);
	// Themes' Slider can't pass a name to its thumb, which is what gets focus.
	useEffect(() => {
		const thumb = sliderRef.current?.querySelector('[role="slider"]');
		thumb?.setAttribute("aria-labelledby", labelId);
		if (applies) thumb?.removeAttribute("aria-describedby");
		else thumb?.setAttribute("aria-describedby", noteId);
	}, [labelId, noteId, applies]);

	const reason = lite
		? t("settings.appearance.glassLite", "Off while visual effects are Lighter")
		: t(
				"settings.appearance.glassNeedsBackground",
				"Needs a custom background",
			);

	return (
		<Flex direction="column" gap="2">
			<Flex align="center" justify="between" gap="3">
				<Flex direction="column" gap="1">
					<Text id={labelId} size="2">
						{t("settings.appearance.glassBlur", "Glass intensity")}
					</Text>
					<Text id={noteId} size="1" color="gray">
						{applies
							? t(
									"settings.appearance.glassBlurDesc",
									"Adjust the background blur effect for glassmorphic elements.",
								)
							: reason}
					</Text>
				</Flex>
				<Text
					size="1"
					color="gray"
					style={{ fontVariantNumeric: "tabular-nums" }}
				>
					{glassBlur}px
				</Text>
			</Flex>
			<Slider
				ref={sliderRef}
				size="1"
				min={0}
				max={MAX_GLASS_BLUR}
				step={1}
				value={[glassBlur]}
				disabled={!applies}
				onValueChange={([next]) => setGlassBlur(next)}
			/>
		</Flex>
	);
};
