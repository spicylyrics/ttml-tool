import { flushSync } from "react-dom";

/**
 * Cross-fades the whole page while the design flips, so switching to Classic
 * on a light-mode system doesn't jump from dark to light in one frame.
 */
export function switchWithCrossFade(apply: () => void) {
	const reduceMotion = window.matchMedia(
		"(prefers-reduced-motion: reduce)",
	).matches;
	if (reduceMotion || !document.startViewTransition) {
		apply();
		return;
	}
	const root = document.documentElement;
	root.classList.add("sl-design-switching");
	const transition = document.startViewTransition(() => flushSync(apply));
	transition.finished.finally(() =>
		root.classList.remove("sl-design-switching"),
	);
}
