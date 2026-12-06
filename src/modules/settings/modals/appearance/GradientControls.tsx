import { Add16Regular, Dismiss12Regular } from "@fluentui/react-icons";
import { Flex, Grid, Text, Tooltip } from "@radix-ui/themes";
import { useRef } from "react";
import { OptionPicker } from "$/components/OptionPicker";
import { resolveCssColor } from "$/modules/settings/logic/effective-color";
import { backgroundGradients } from "$/modules/settings/states/gradients";
import { generateGradient } from "$/utils/colorScale";
import styles from "./Looks.module.css";
import { SliderRow } from "./SliderRow";
import type { AppearanceSectionState } from "./sectionState";

const MAX_STOPS = 4;

type GradientState = Pick<
	AppearanceSectionState,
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
	| "t"
>;

/** Pick a preset gradient, or build one from up to four colors. */
export const GradientControls = (state: GradientState) => {
	const { useCustomGradient, setUseCustomGradient, t } = state;
	return (
		<Flex direction="column" gap="4">
			<OptionPicker<"presets" | "custom">
				variant="segmented"
				size="1"
				value={useCustomGradient ? "custom" : "presets"}
				onValueChange={(next) => setUseCustomGradient(next === "custom")}
				label={t("settings.appearance.mode.gradient", "Gradient")}
				options={[
					{
						value: "presets",
						label: t("settings.appearance.gradientPresets", "Presets"),
					},
					{
						value: "custom",
						label: t("settings.appearance.looks.custom", "Custom"),
					},
				]}
			/>
			{useCustomGradient ? (
				<CustomGradient {...state} />
			) : (
				<Grid columns="4" gap="2">
					{backgroundGradients.map((gradient) => (
						<Tooltip key={gradient.id} content={gradient.name}>
							<button
								type="button"
								className={styles.gradientPreset}
								style={{ background: gradient.css }}
								aria-label={gradient.name}
								aria-pressed={state.selectedGradient === gradient.id}
								onClick={() => state.setSelectedGradient(gradient.id)}
							/>
						</Tooltip>
					))}
				</Grid>
			)}
		</Flex>
	);
};

const CustomGradient = ({
	customGradientColors: colors,
	setCustomGradientColors: setColors,
	customGradientType: type,
	setCustomGradientType: setType,
	customGradientOpacity: opacity,
	setCustomGradientOpacity: setOpacity,
	customGradientCenter: center,
	setCustomGradientCenter: setCenter,
	customGradientAngle: angle,
	setCustomGradientAngle: setAngle,
	customGradientSize: size,
	setCustomGradientSize: setSize,
	t,
}: GradientState) => {
	const rowRef = useRef<HTMLDivElement>(null);
	const setStop = (index: number, color: string) =>
		setColors(colors.map((c, i) => (i === index ? color : c)));
	// A new stop starts as the current accent, so it fits the look.
	const addStop = () => {
		const node = rowRef.current;
		const accent = node && resolveCssColor("var(--accent-9)", node)?.hex;
		setColors([...colors, accent ?? colors[colors.length - 1] ?? "#7028e4"]);
	};
	const colorLabel = (index: number) =>
		t("settings.appearance.gradientColor", "Color {n}", { n: index + 1 });

	return (
		<Flex direction="column" gap="4">
			<div
				className={styles.gradientPreview}
				style={{
					background: generateGradient(colors, type, center, angle, size),
				}}
			/>

			<Flex align="center" justify="between" gap="3" wrap="wrap">
				<Text size="2">
					{t("settings.appearance.gradientColors", "Colors")}
				</Text>
				<div ref={rowRef} className={styles.stops}>
					{colors.map((color, index) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: stops are plain strings and may repeat
						<div key={index} className={styles.stop}>
							<label
								className={styles.swatch}
								style={{ ["--swatch" as string]: color }}
							>
								<input
									type="color"
									className={styles.swatchInput}
									value={color}
									onChange={(event) => setStop(index, event.target.value)}
									aria-label={colorLabel(index)}
								/>
							</label>
							{colors.length > 1 && (
								<button
									type="button"
									className={styles.stopRemove}
									aria-label={`${t("common.remove", "Remove")}: ${colorLabel(index)}`}
									onClick={() =>
										setColors(colors.filter((_, i) => i !== index))
									}
								>
									<Dismiss12Regular aria-hidden />
								</button>
							)}
						</div>
					))}
					{colors.length < MAX_STOPS && (
						<button
							type="button"
							className={`${styles.swatch} ${styles.swatchEmpty} ${styles.addStop}`}
							aria-label={t(
								"settings.appearance.addGradientColor",
								"Add color",
							)}
							onClick={addStop}
						>
							<Add16Regular aria-hidden />
						</button>
					)}
				</div>
			</Flex>

			<Flex align="center" justify="between" gap="3" wrap="wrap">
				<Text size="2">
					{t("settings.appearance.gradientType", "Gradient type")}
				</Text>
				<OptionPicker<"linear" | "radial" | "conic">
					variant="segmented"
					size="1"
					value={type}
					onValueChange={setType}
					label={t("settings.appearance.gradientType", "Gradient type")}
					options={[
						{
							value: "linear",
							label: t("settings.appearance.type.linear", "Linear"),
						},
						{
							value: "radial",
							label: t("settings.appearance.type.radial", "Radial"),
						},
						{
							value: "conic",
							label: t("settings.appearance.type.conic", "Conic"),
						},
					]}
				/>
			</Flex>

			<Grid columns={{ initial: "1", sm: "2" }} gapX="5" gapY="4">
				<SliderRow
					label={t("settings.appearance.gradientOpacity", "Gradient opacity")}
					value={opacity}
					display={`${Math.round(opacity * 100)}%`}
					defaultValue={1}
					min={0}
					max={1}
					step={0.01}
					onChange={setOpacity}
					t={t}
				/>
				<SliderRow
					label={t("settings.appearance.gradientSize", "Gradient scale")}
					value={size}
					display={`${Math.round(size * 100)}%`}
					defaultValue={1}
					min={0.1}
					max={3}
					step={0.1}
					onChange={setSize}
					t={t}
				/>
				{type !== "radial" && (
					<SliderRow
						label={t("settings.appearance.gradientAngle", "Angle")}
						value={angle}
						display={`${angle}°`}
						defaultValue={45}
						min={0}
						max={360}
						step={1}
						onChange={setAngle}
						t={t}
					/>
				)}
				{type !== "linear" && (
					<>
						<SliderRow
							label={t(
								"settings.appearance.gradientCenterX",
								"Center X (horizontal)",
							)}
							value={center[0]}
							display={`${center[0]}%`}
							defaultValue={50}
							min={0}
							max={100}
							step={1}
							onChange={(x) => setCenter([x, center[1]])}
							t={t}
						/>
						<SliderRow
							label={t(
								"settings.appearance.gradientCenterY",
								"Center Y (vertical)",
							)}
							value={center[1]}
							display={`${center[1]}%`}
							defaultValue={50}
							min={0}
							max={100}
							step={1}
							onChange={(y) => setCenter([center[0], y])}
							t={t}
						/>
					</>
				)}
			</Grid>
		</Flex>
	);
};
