import { useStore } from "jotai";
import { type RefObject, useLayoutEffect } from "react";
import {
	spectrogramAppliedScrollAtom,
	spectrogramScrollLeftAtom,
	spectrogramZoomAtom,
} from "$/modules/spectrogram/states";

type Store = ReturnType<typeof useStore>;

/**
 * The scroll position that goes with `renderedZoom`.
 *
 * The scroll atom leads the React tree by a render. While the zoom matches
 * what is rendered, the atom's scroll is safe to pair with it. Mid-zoom the two
 * atoms are ahead of the tiles, so the rendered scroll stays the one to use.
 */
function viewScrollLeft(
	store: Store,
	renderedZoom: number,
	renderedScrollLeft: number,
) {
	return store.get(spectrogramZoomAtom) === renderedZoom
		? store.get(spectrogramScrollLeftAtom)
		: renderedScrollLeft;
}

/**
 * The scroll the content is positioned with for `renderedZoom`, falling back to
 * `fallback` before the content has been positioned for that zoom. Anything
 * drawn against the content (playhead handle, ruler, hover line) reads this so
 * it agrees with the content whatever the React render timing.
 */
export function appliedScrollLeft(
	store: Store,
	renderedZoom: number,
	fallback: number,
) {
	const applied = store.get(spectrogramAppliedScrollAtom);
	return applied && applied.zoom === renderedZoom ? applied.x : fallback;
}

/**
 * Scrolls the spectrogram's content by writing its transform straight from the
 * scroll atom, in the same step the playhead moves in.
 *
 * Going through a React render instead left the content a frame behind the
 * playhead. At a high zoom that frame is tens of pixels, so a followed
 * playhead drifted off its spot and snapped back every frame.
 *
 * Whole pixels keep the tiles sharp; a zoom in progress scrolls fractionally.
 * The position it applies is published in spectrogramAppliedScrollAtom.
 */
export function useScrollTransform(
	contentRef: RefObject<HTMLElement | null>,
	zoom: number,
	scrollLeft: number,
	isZooming: boolean,
	active: boolean,
) {
	const store = useStore();

	useLayoutEffect(() => {
		if (!active) return;
		const apply = () => {
			const el = contentRef.current;
			if (!el) return;
			const raw = viewScrollLeft(store, zoom, scrollLeft);
			const x = isZooming ? raw : Math.round(raw);
			el.style.transform = `translate3d(${-x}px, 0, 0)`;
			store.set(spectrogramAppliedScrollAtom, { zoom, x });
		};
		apply();
		return store.sub(spectrogramScrollLeftAtom, () => {
			if (store.get(spectrogramZoomAtom) === zoom) apply();
		});
	}, [store, contentRef, zoom, scrollLeft, isZooming, active]);
}
