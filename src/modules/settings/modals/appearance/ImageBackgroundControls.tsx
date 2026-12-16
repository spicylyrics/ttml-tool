import { Button, Flex, Grid, Text } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useRef } from "react";
import {
	customBackgroundBlurAtom,
	customBackgroundBrightnessAtom,
	customBackgroundImageAtom,
	customBackgroundMaskAtom,
	customBackgroundOpacityAtom,
} from "../customBackground/storage";
import { SliderRow } from "./SliderRow";
import type { AppearanceSectionState } from "./sectionState";

/** The image background: pick or clear the image, then tune how it sits. */
export const ImageBackgroundControls = ({
	t,
}: {
	t: AppearanceSectionState["t"];
}) => {
	const [image, setImage] = useAtom(customBackgroundImageAtom);
	const [opacity, setOpacity] = useAtom(customBackgroundOpacityAtom);
	const [mask, setMask] = useAtom(customBackgroundMaskAtom);
	const [blur, setBlur] = useAtom(customBackgroundBlurAtom);
	const [brightness, setBrightness] = useAtom(customBackgroundBrightnessAtom);
	const fileInputRef = useRef<HTMLInputElement>(null);

	return (
		<Flex direction="column" gap="4">
			<Flex align="center" justify="between" gap="3" wrap="wrap">
				<Text size="2" color="gray">
					{image
						? t("settings.common.customBackgroundEnabled", "Background set")
						: t(
								"settings.common.customBackgroundDesc",
								"Choose an image to use as the background.",
							)}
				</Text>
				<input
					ref={fileInputRef}
					type="file"
					accept="image/*"
					hidden
					onChange={(event) => {
						const file = event.target.files?.[0];
						if (file) setImage(file);
						event.target.value = "";
					}}
				/>
				<Flex gap="3" align="center">
					<Button variant="soft" onClick={() => fileInputRef.current?.click()}>
						{t("settings.common.customBackgroundPick", "Choose image")}
					</Button>
					{image && (
						<Button variant="ghost" color="gray" onClick={() => setImage(null)}>
							{t("settings.common.customBackgroundClear", "Clear")}
						</Button>
					)}
				</Flex>
			</Flex>

			{image && (
				<Grid columns={{ initial: "1", sm: "2" }} gapX="5" gapY="4">
					<SliderRow
						label={t("settings.common.customBackgroundOpacity", "Opacity")}
						value={opacity}
						display={`${Math.round(opacity * 100)}%`}
						defaultValue={0.8}
						min={0}
						max={1}
						step={0.01}
						onChange={setOpacity}
						note={
							opacity >= 0.9
								? t(
										"settings.common.customBackgroundOpacityWarning",
										"If this value is too high, the page content may be hard to read.",
									)
								: undefined
						}
						t={t}
					/>
					<SliderRow
						label={t("settings.common.customBackgroundMask", "Mask")}
						value={mask}
						display={`${Math.round(mask * 100)}%`}
						defaultValue={0.2}
						min={0}
						max={1}
						step={0.01}
						onChange={setMask}
						t={t}
					/>
					<SliderRow
						label={t("settings.common.customBackgroundBlur", "Blur radius")}
						value={blur}
						display={`${blur.toFixed(0)}px`}
						defaultValue={0}
						min={0}
						max={30}
						step={1}
						onChange={setBlur}
						t={t}
					/>
					<SliderRow
						label={t(
							"settings.common.customBackgroundBrightness",
							"Brightness",
						)}
						value={brightness}
						display={`${Math.round(brightness * 100)}%`}
						defaultValue={1}
						min={0.5}
						max={1.5}
						step={0.01}
						onChange={setBrightness}
						t={t}
					/>
				</Grid>
			)}
		</Flex>
	);
};
