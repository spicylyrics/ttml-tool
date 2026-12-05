import { createInstance } from "i18next";
import {
	Children,
	isValidElement,
	type ReactElement,
	type ReactNode,
} from "react";
import { describe, expect, it, vi } from "vitest";
import { FontLibrarySection } from "./FontLibrarySection";

type CardProps = {
	children?: ReactNode;
	selected?: boolean;
	onClick?: () => void;
};

function findFontCard(
	node: ReactNode,
	font: string,
): ReactElement<CardProps> | undefined {
	let match: ReactElement<CardProps> | undefined;
	Children.forEach(node, (child) => {
		if (!isValidElement<CardProps>(child)) return;
		if (child.key === font) match = child;
		else match ??= findFontCard(child.props.children, font);
	});
	return match;
}

async function renderProps(appFont: string) {
	const i18n = createInstance();
	await i18n.init({ lng: "en-US", resources: {} });
	const handleSelectFont = vi.fn();
	return {
		handleSelectFont,
		props: {
			t: i18n.t,
			appFont,
			appFontWeight: "400",
			appFontStyle: "normal",
			filteredGoogleFonts: ["Pacifico"],
			filteredSystemFonts: ["Arial"],
			handleSelectFont,
		},
	};
}

describe("system font selection", () => {
	it("saves a system font with a fallback and highlights it once saved", async () => {
		const { props, handleSelectFont } = await renderProps("Inter");
		const before = findFontCard(FontLibrarySection(props), "Arial");
		expect(before?.props.selected).toBe(false);
		before?.props.onClick?.();
		expect(handleSelectFont).toHaveBeenCalledWith('"Arial", sans-serif');
		const after = findFontCard(
			FontLibrarySection({ ...props, appFont: '"Arial", sans-serif' }),
			"Arial",
		);
		expect(after?.props.selected).toBe(true);
	});

	it("still highlights a bare name saved by an earlier version", async () => {
		const { props } = await renderProps("Arial");
		const card = findFontCard(FontLibrarySection(props), "Arial");
		expect(card?.props.selected).toBe(true);
	});
});

describe("library font selection", () => {
	it("saves a library font as a quoted stack and highlights it", async () => {
		const { props, handleSelectFont } = await renderProps("Inter");
		const card = findFontCard(FontLibrarySection(props), "Pacifico");
		expect(card?.props.selected).toBe(false);
		card?.props.onClick?.();
		expect(handleSelectFont).toHaveBeenCalledWith('"Pacifico", sans-serif');
		const after = findFontCard(
			FontLibrarySection({ ...props, appFont: '"Pacifico", sans-serif' }),
			"Pacifico",
		);
		expect(after?.props.selected).toBe(true);
	});
});
