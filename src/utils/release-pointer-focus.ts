/** Controls that take keys of their own while focused, but nothing you type into. */
const CONTROL = 'button, [role="slider"]';
const OVERLAY =
	'[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';

/** Radix gives popovers the dialog role too, but only they sit in this wrapper. */
export const isPopover = (overlay: Element) =>
	!!overlay.closest("[data-radix-popper-content-wrapper]");

/**
 * Leaves the text field being typed in, which saves it, unless the press landed
 * on that field. For surfaces that cancel the press, since browsers then skip
 * the focus change and the field would keep taking the sync keys.
 */
export const releaseTextField = (pressed: EventTarget) => {
	const focused = document.activeElement;
	if (focused === pressed) return;
	if (
		focused instanceof HTMLInputElement ||
		focused instanceof HTMLTextAreaElement
	)
		focused.blur();
};

/**
 * Gives the keyboard back to the editor after a control is used with the mouse.
 *
 * Browsers leave focus on whatever was clicked or dragged, and Radix returns it
 * to a menu's trigger when the menu closes. The next sync key then went to the
 * slider, or Space opened the menu again, until a word was clicked. Focus that
 * was moved with Tab stays put, so keyboard use is unchanged.
 */
export function releasePointerFocus(): () => void {
	let usingPointer = false;
	let pointerDown = false;

	const onPointerDown = () => {
		usingPointer = true;
		pointerDown = true;
	};
	// Only at the end of the press: a slider needs its thumb focused mid-drag.
	const onPointerEnd = () => {
		pointerDown = false;
		const focused = document.activeElement;
		if (!(focused instanceof HTMLElement) || !focused.matches(CONTROL)) return;
		// A dialog keeps focus inside itself; a popover has no need to.
		const overlay = focused.closest(OVERLAY);
		if (!overlay || isPopover(overlay)) focused.blur();
	};
	// Focus that arrives without a press: a closing menu handing it back, or a
	// clicked label. Inside an overlay it is the overlay setting itself up.
	const onFocusIn = (event: FocusEvent) => {
		if (!usingPointer || pointerDown) return;
		const { target } = event;
		if (!(target instanceof HTMLElement) || !target.matches(CONTROL)) return;
		if (!target.closest(OVERLAY)) target.blur();
	};
	// Only Tab moves focus on purpose. Counting Escape or a shortcut would leave
	// focus on the trigger of a menu that the mouse opened.
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Tab") usingPointer = false;
	};

	window.addEventListener("pointerdown", onPointerDown, true);
	window.addEventListener("pointerup", onPointerEnd);
	window.addEventListener("pointercancel", onPointerEnd);
	window.addEventListener("focusin", onFocusIn);
	window.addEventListener("keydown", onKeyDown, true);
	return () => {
		window.removeEventListener("pointerdown", onPointerDown, true);
		window.removeEventListener("pointerup", onPointerEnd);
		window.removeEventListener("pointercancel", onPointerEnd);
		window.removeEventListener("focusin", onFocusIn);
		window.removeEventListener("keydown", onKeyDown, true);
	};
}
