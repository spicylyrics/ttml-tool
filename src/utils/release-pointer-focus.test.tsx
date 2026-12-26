// @vitest-environment jsdom
import {
	Button,
	Dialog,
	DropdownMenu,
	Popover,
	Slider,
	Theme,
} from "@radix-ui/themes";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isEditing } from "./keybindings";
import { releasePointerFocus, releaseTextField } from "./release-pointer-focus";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

let root: Root;
let container: HTMLDivElement;
let stop: () => void;

beforeEach(() => {
	vi.stubGlobal(
		"ResizeObserver",
		class {
			observe() {}
			unobserve() {}
			disconnect() {}
		},
	);
	// jsdom has no pointer capture, which the slider uses while dragging.
	Object.assign(HTMLElement.prototype, {
		setPointerCapture() {},
		releasePointerCapture() {},
		hasPointerCapture: () => false,
	});
	container = document.createElement("div");
	document.body.append(container);
	root = createRoot(container);
	stop = releasePointerFocus();
});

afterEach(async () => {
	await act(async () => root.unmount());
	stop();
	container.remove();
	vi.unstubAllGlobals();
});

const render = (ui: ReactNode) =>
	act(async () => root.render(<Theme>{ui}</Theme>));

const find = (selector: string) => {
	const element = document.querySelector<HTMLElement>(selector);
	if (!element) throw new Error(`${selector} missing`);
	return element;
};

const pointer = (type: string, target: HTMLElement) =>
	target.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0 }));

/** A mouse press as the browser does it: focus on the way down, then the click. */
const press = (target: HTMLElement) =>
	act(async () => {
		pointer("pointerdown", target);
		if (target.matches("button, input, [tabindex]")) target.focus();
		pointer("pointerup", target);
		target.click();
	});

const keyDown = (key: string) => {
	const target = document.activeElement ?? document.body;
	const event = new KeyboardEvent("keydown", {
		key,
		bubbles: true,
		cancelable: true,
	});
	target.dispatchEvent(event);
	return event;
};

/** Whether the editor's shortcuts are blocked for a key pressed right now. */
const isBlocked = (key: string) => {
	const event = new KeyboardEvent("keydown", { key });
	Object.defineProperty(event, "target", {
		value: document.activeElement ?? document.body,
	});
	return isEditing(event);
};

describe("releaseTextField", () => {
	it("leaves and saves the field unless the press landed on it", async () => {
		const saved = vi.fn();
		await render(<input onBlur={saved} />);
		const field = find("input");
		await act(async () => field.focus());
		await act(async () => releaseTextField(field));
		expect(document.activeElement).toBe(field);
		await act(async () => releaseTextField(container));
		expect(document.activeElement).toBe(document.body);
		expect(saved).toHaveBeenCalledOnce();
	});
});

describe("releasePointerFocus", () => {
	it("frees the keys once a slider is let go, not while it is dragged", async () => {
		await render(<Slider defaultValue={[5]} />);
		const thumb = find('[role="slider"]');
		await act(async () => {
			pointer("pointerdown", thumb);
			thumb.focus();
		});
		expect(document.activeElement).toBe(thumb);
		expect(isBlocked("g")).toBe(true);
		await act(async () => {
			pointer("pointerup", thumb);
		});
		expect(document.activeElement).toBe(document.body);
		expect(isBlocked("g")).toBe(false);
	});

	it("leaves a slider reached with Tab its keys", async () => {
		await render(<Slider defaultValue={[5]} />);
		const thumb = find('[role="slider"]');
		await press(thumb);
		await act(async () => {
			keyDown("Tab");
			thumb.focus();
		});
		expect(document.activeElement).toBe(thumb);
		expect(isBlocked("ArrowLeft")).toBe(true);
	});

	it("leaves a clicked text field focused", async () => {
		await render(<input />);
		await press(find("input"));
		expect(document.activeElement).toBe(find("input"));
	});

	const menu = (
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				<Button id="trigger">Open</Button>
			</DropdownMenu.Trigger>
			<DropdownMenu.Content>
				<DropdownMenu.Item>First</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	);
	const settle = () =>
		act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20));
		});

	it.each([
		["picking an option", () => press(find('[role="menuitem"]'))],
		["Escape", () => act(async () => void keyDown("Escape"))],
	])("doesn't leave a mouse-opened menu's trigger focused after %s", async (_how, close) => {
		await render(menu);
		await press(find("#trigger"));
		expect(find('[role="menu"]').contains(document.activeElement)).toBe(true);
		await close();
		await settle();
		expect(document.querySelector('[role="menu"]')).toBeNull();
		expect(document.activeElement).toBe(document.body);
	});

	it("returns focus to the trigger of a menu opened by keyboard", async () => {
		await render(menu);
		await act(async () => {
			keyDown("Tab");
			find("#trigger").focus();
			keyDown("Enter");
		});
		await act(async () => void keyDown("Escape"));
		await settle();
		expect(document.querySelector('[role="menu"]')).toBeNull();
		expect(document.activeElement).toBe(find("#trigger"));
	});

	it("lets the editor's keys through an open popover once its slider is let go", async () => {
		await render(
			<Popover.Root>
				<Popover.Trigger>
					<Button id="trigger">Open</Button>
				</Popover.Trigger>
				<Popover.Content>
					<Slider defaultValue={[5]} />
				</Popover.Content>
			</Popover.Root>,
		);
		await press(find("#trigger"));
		const popover = find('[role="dialog"]');
		// Untouched, the popover holds focus and its keys.
		expect(popover.contains(document.activeElement)).toBe(true);
		expect(isBlocked("g")).toBe(true);
		await press(find('[role="slider"]'));
		expect(popover.getAttribute("data-state")).toBe("open");
		expect(isBlocked("g")).toBe(false);
		// Escape still closes the popover rather than reaching the editor.
		expect(isBlocked("Escape")).toBe(true);
	});

	it("keeps focus and plain keys inside a real dialog", async () => {
		await render(
			<Dialog.Root defaultOpen>
				<Dialog.Content aria-describedby={undefined}>
					<Dialog.Title>Settings</Dialog.Title>
					<Slider defaultValue={[5]} />
				</Dialog.Content>
			</Dialog.Root>,
		);
		const thumb = find('[role="slider"]');
		await press(thumb);
		expect(document.activeElement).toBe(thumb);
		thumb.blur();
		expect(isBlocked("g")).toBe(true);
	});
});
