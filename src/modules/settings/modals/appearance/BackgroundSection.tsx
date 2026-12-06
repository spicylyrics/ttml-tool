import { Card, Flex } from "@radix-ui/themes";
import { OptionPicker } from "$/components/OptionPicker";
import { GlassControl } from "./GlassControl";
import { GradientControls } from "./GradientControls";
import { ImageBackgroundControls } from "./ImageBackgroundControls";
import type { AppearanceSectionState } from "./sectionState";

export const BackgroundSection = ({
	backgroundMode,
	setBackgroundMode,
	glassBlur,
	setGlassBlur,
	t,
	...gradient
}: Pick<
	AppearanceSectionState,
	| "backgroundMode"
	| "setBackgroundMode"
	| "selectedGradient"
	| "setSelectedGradient"
	| "useCustomGradient"
	| "setUseCustomGradient"
	| "customGradientColors"
	| "setCustomGradientColors"
	| "customGradientType"
	| "setCustomGradientType"
	| "customGradientOpacity"
	| "setCustomGradientOpacity"
	| "customGradientCenter"
	| "setCustomGradientCenter"
	| "customGradientAngle"
	| "setCustomGradientAngle"
	| "customGradientSize"
	| "setCustomGradientSize"
	| "glassBlur"
	| "setGlassBlur"
	| "t"
>) => (
	<Flex direction="column" gap="3">
		<OptionPicker<"none" | "image" | "gradient">
			variant="segmented"
			size="2"
			value={backgroundMode}
			onValueChange={setBackgroundMode}
			label={t("settings.appearance.background", "Background")}
			options={[
				{ value: "none", label: t("settings.appearance.mode.none", "None") },
				{
					value: "image",
					label: t("settings.appearance.mode.image", "Image"),
				},
				{
					value: "gradient",
					label: t("settings.appearance.mode.gradient", "Gradient"),
				},
			]}
		/>

		{backgroundMode === "image" && (
			<Card>
				<ImageBackgroundControls t={t} />
			</Card>
		)}

		{backgroundMode === "gradient" && (
			<Card>
				<GradientControls {...gradient} t={t} />
			</Card>
		)}

		<GlassControl glassBlur={glassBlur} setGlassBlur={setGlassBlur} t={t} />
	</Flex>
);
