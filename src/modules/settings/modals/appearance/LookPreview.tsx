import type { CSSProperties } from "react";
import type { AppearancePreset } from "$/modules/settings/states";
import styles from "./Looks.module.css";

/**
 * The accent a set of settings paints, as a CSS color. Undefined means the
 * look's own default: lavender under the design.
 */
export function previewAccent(
	settings: Pick<
		AppearancePreset["settings"],
		| "useCustomAccent"
		| "customAccentColor"
		| "accentColor"
		| "spicyLyricsDesign"
	>,
): string | undefined {
	if (settings.useCustomAccent && settings.customAccentColor)
		return settings.customAccentColor;
	if (settings.spicyLyricsDesign !== false) return undefined;
	return `var(--${settings.accentColor ?? "red"}-9)`;
}

const Pane = ({ look }: { look: "spicy-lyrics" | "light" | "dark" }) => (
	<span
		className={`${styles.previewPane}${look === "spicy-lyrics" ? "" : ` ${look}`}`}
		data-look-preview={look === "spicy-lyrics" ? look : undefined}
	>
		<span className={styles.previewChrome} />
		<span className={styles.previewLine}>
			<span className={styles.previewWord} data-accent="" data-wide="" />
			<span className={styles.previewWord} />
		</span>
		<span className={styles.previewLine}>
			<span className={styles.previewWord} />
			<span className={styles.previewWord} data-wide="" />
		</span>
	</span>
);

/** A small drawing of the editor in a look, built from the look's own tokens. */
export const LookPreview = ({
	design,
	accent,
}: {
	design: boolean;
	accent: string | undefined;
}) => (
	<span
		className={styles.preview}
		aria-hidden
		style={accent ? ({ "--p-accent": accent } as CSSProperties) : undefined}
	>
		{design ? (
			<Pane look="spicy-lyrics" />
		) : (
			<>
				<Pane look="light" />
				<Pane look="dark" />
			</>
		)}
	</span>
);
