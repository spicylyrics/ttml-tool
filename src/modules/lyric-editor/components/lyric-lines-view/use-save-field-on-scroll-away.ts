import { useEffect } from "react";

/**
 * Leaves a field once it is scrolled out of view, which saves it as clicking
 * away does. The list unmounts rows that are far enough away, and React sends
 * no blur for an unmounted field, so what was typed would be lost.
 *
 * The scroll event comes before the animation frame the list unmounts rows in,
 * so the field is always still there to save.
 */
export function useSaveFieldOnScrollAway(
	viewElRef: React.RefObject<HTMLElement | null>,
	hasLines: boolean,
) {
	useEffect(() => {
		const viewEl = viewElRef.current;
		if (!hasLines || !viewEl) return;
		const onScroll = () => {
			const field = document.activeElement;
			if (!(field instanceof HTMLInputElement) || !viewEl.contains(field))
				return;
			const view = viewEl.getBoundingClientRect();
			const { top, bottom } = field.getBoundingClientRect();
			if (bottom < view.top || top > view.bottom) field.blur();
		};
		viewEl.addEventListener("scroll", onScroll, { passive: true });
		return () => viewEl.removeEventListener("scroll", onScroll);
	}, [viewElRef, hasLines]);
}
