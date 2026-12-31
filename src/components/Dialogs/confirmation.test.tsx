// @vitest-environment jsdom
import { Theme } from "@radix-ui/themes";
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { confirmDialogAtom } from "$/states/dialogs";
import { ConfirmationDialog } from "./confirmation";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (_key: string, fallback: string) => fallback }),
}));

let root: Root;

beforeEach(() => {
	vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	const container = document.createElement("div");
	document.body.append(container);
	root = createRoot(container);
});

afterEach(() => {
	act(() => root.unmount());
	document.body.replaceChildren();
	vi.unstubAllGlobals();
});

const click = (label: string) =>
	act(() => {
		const button = [...document.querySelectorAll("button")].find(
			(candidate) => candidate.textContent === label,
		);
		if (!button) throw new Error(`No button "${label}"`);
		button.click();
	});

it("keeps a second dialog that the first one's confirm opens", () => {
	const store = createStore();
	const onCancel = vi.fn();
	store.set(confirmDialogAtom, {
		open: true,
		title: "First",
		description: "First warning",
		confirmText: "Continue",
		onConfirm: () =>
			store.set(confirmDialogAtom, {
				open: true,
				title: "Second",
				description: "Second warning",
				cancelText: "Go back",
				onCancel,
			}),
	});
	act(() =>
		root.render(
			<Provider store={store}>
				<Theme>
					<ConfirmationDialog />
				</Theme>
			</Provider>,
		),
	);

	click("Continue");
	expect(store.get(confirmDialogAtom)).toMatchObject({
		open: true,
		title: "Second",
	});
	expect(document.body.textContent).toContain("Second warning");

	click("Go back");
	expect(onCancel).toHaveBeenCalledOnce();
	expect(store.get(confirmDialogAtom).open).toBe(false);
});
