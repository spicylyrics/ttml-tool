// @vitest-environment jsdom
import { Theme } from "@radix-ui/themes";
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("react-i18next", () => ({
	useTranslation: () => ({ t: (key: string) => key }),
}));

import { createProjectPromptAtom } from "$/modules/project/folder-project/state";
import { whichIsVocalsDialogAtom } from "$/states/dialogs";
import { WhichIsVocalsDialog } from "./which-is-vocals";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

const files = [new File([], "1.mp3"), new File([], "2.mp3")];
const onPick = vi.fn();
let root: Root;
let store: ReturnType<typeof createStore>;

const button = (text: string) =>
	[...document.querySelectorAll("button")].find((b) => b.textContent === text);

beforeEach(async () => {
	onPick.mockClear();
	store = createStore();
	store.set(whichIsVocalsDialogAtom, { open: true, files, onPick });
	const host = document.body.appendChild(document.createElement("div"));
	root = createRoot(host);
	await act(async () =>
		root.render(
			<Provider store={store}>
				<Theme>
					<WhichIsVocalsDialog />
				</Theme>
			</Provider>,
		),
	);
});
afterEach(async () => {
	await act(async () => root.unmount());
	document.body.replaceChildren();
});

it("takes the clicked file as the vocals and closes", async () => {
	await act(async () => button("2.mp3")?.click());
	expect(onPick).toHaveBeenCalledExactlyOnceWith(files[1]);
	expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);
});

it("picks nothing on Cancel or Escape", async () => {
	await act(async () => button("common.cancel")?.click());
	expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);

	await act(async () =>
		store.set(whichIsVocalsDialogAtom, { open: true, files, onPick }),
	);
	await act(async () => {
		document.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
		);
	});
	expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);
	expect(onPick).not.toHaveBeenCalled();
});

it("offers to add or replace for a file opened alone", async () => {
	const onReplace = vi.fn();
	const ask = () =>
		act(async () =>
			store.set(whichIsVocalsDialogAtom, {
				open: true,
				files: [files[0]],
				onPick,
				onReplace,
			}),
		);
	await ask();
	await act(async () => button("dialog.whichIsVocals.add")?.click());
	expect(onPick).toHaveBeenCalledExactlyOnceWith(files[0]);
	expect(onReplace).not.toHaveBeenCalled();
	await ask();
	await act(async () => button("dialog.whichIsVocals.replace")?.click());
	expect(onReplace).toHaveBeenCalledOnce();
	expect(store.get(whichIsVocalsDialogAtom).open).toBe(false);
});

it("waits for the create project prompt", async () => {
	await act(async () => store.set(createProjectPromptAtom, true));
	expect(button("1.mp3")).toBeUndefined();
	await act(async () => store.set(createProjectPromptAtom, false));
	expect(button("1.mp3")).toBeDefined();
});
