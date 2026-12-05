import { CheckmarkCircle20Filled } from "@fluentui/react-icons";
import { Flex, Grid, ScrollArea, Text } from "@radix-ui/themes";
import { type ReactNode, useEffect, useRef } from "react";
import { SelectablePanel } from "$/components/Panel";
import { SectionHeader } from "$/components/SectionHeader";
import { DEFAULT_FONTS } from "./catalog";
import styles from "./FontLibrarySection.module.css";
import { fontStack } from "./fontHelpers";
import { loadGoogleFontPreview } from "./googleFonts";
import type { FontSelection } from "./useFontSelection";

/**
 * Fetches a library font's preview once its card scrolls into view, so the
 * grid shows 270 real fonts but only downloads the ones someone looks at.
 */
function useLazyFontPreview(name: string | undefined) {
	const ref = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const element = ref.current;
		if (!name || !element) return;
		if (typeof IntersectionObserver === "undefined") {
			loadGoogleFontPreview(name);
			return;
		}
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) {
				loadGoogleFontPreview(name);
				observer.disconnect();
			}
		});
		observer.observe(element);
		return () => observer.disconnect();
	}, [name]);
	return ref;
}

/** One pickable font. The check pairs with the ring so selection isn't color only. */
const FontCard = ({
	selected,
	onClick,
	tall = false,
	previewFont,
	children,
}: {
	selected: boolean;
	onClick: () => void;
	tall?: boolean;
	/** A library font to fetch when the card becomes visible. */
	previewFont?: string;
	children: ReactNode;
}) => {
	const previewRef = useLazyFontPreview(previewFont);
	return (
		<SelectablePanel
			selected={selected}
			onClick={onClick}
			className={tall ? styles.tallCard : styles.card}
		>
			<span className={styles.cardBody}>
				<span className={styles.cardText} ref={previewRef}>
					{children}
				</span>
				{selected && (
					<CheckmarkCircle20Filled
						className={styles.check}
						aria-hidden="true"
					/>
				)}
			</span>
		</SelectablePanel>
	);
};

export const FontLibrarySection = ({
	t,
	appFont,
	appFontWeight,
	appFontStyle,
	filteredGoogleFonts,
	filteredSystemFonts,
	handleSelectFont,
}: Pick<
	FontSelection,
	| "t"
	| "appFont"
	| "appFontWeight"
	| "appFontStyle"
	| "filteredGoogleFonts"
	| "filteredSystemFonts"
	| "handleSelectFont"
>) => (
	<ScrollArea
		type="always"
		scrollbars="vertical"
		style={{ flexGrow: 1, minHeight: 0 }}
	>
		<Flex direction="column" gap="4" pr="4" pb="6">
			<Flex direction="column" gap="2">
				<SectionHeader
					size="3"
					title={t("settings.appearance.defaultFonts", "Standard font stacks")}
				/>
				<Grid columns="repeat(auto-fill, minmax(280px, 1fr))" gap="3">
					{DEFAULT_FONTS.map((font) => (
						<FontCard
							key={font.label}
							selected={appFont === font.value}
							onClick={() => handleSelectFont(font.value)}
						>
							<Text size="3" style={{ fontFamily: font.value }}>
								{font.label}
							</Text>
						</FontCard>
					))}
				</Grid>
			</Flex>

			{filteredSystemFonts.length > 0 && (
				<Flex direction="column" gap="2">
					<SectionHeader
						size="3"
						title={t("settings.appearance.systemFonts", "System fonts")}
					/>
					<Grid columns="repeat(auto-fill, minmax(280px, 1fr))" gap="3">
						{filteredSystemFonts.map((font) => (
							<FontCard
								key={font}
								// A bare name is how older versions saved a system font.
								selected={appFont === fontStack(font) || appFont === font}
								onClick={() => handleSelectFont(fontStack(font))}
							>
								<Text
									size="4"
									style={{
										fontFamily: fontStack(font),
										fontWeight: appFontWeight,
										fontStyle: appFontStyle,
									}}
								>
									{font}
								</Text>
							</FontCard>
						))}
					</Grid>
				</Flex>
			)}

			<Flex direction="column" gap="2">
				<SectionHeader
					size="3"
					title={t("settings.appearance.googleFonts", "Google Fonts library")}
				/>
				<Grid columns="repeat(auto-fill, minmax(280px, 1fr))" gap="3">
					{filteredGoogleFonts.map((font) => (
						<FontCard
							key={font}
							tall
							previewFont={font}
							selected={appFont === fontStack(font)}
							onClick={() => handleSelectFont(fontStack(font))}
						>
							<Text size="1" color="gray">
								{font}
							</Text>
							<Text
								size="5"
								className={styles.sample}
								style={{
									fontFamily: fontStack(font),
									fontWeight: appFontWeight,
									fontStyle: appFontStyle,
								}}
							>
								{font}
							</Text>
						</FontCard>
					))}
				</Grid>
			</Flex>
		</Flex>
	</ScrollArea>
);
