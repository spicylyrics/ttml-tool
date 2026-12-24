import type { useStore } from "jotai";
import { currentTimeAtom } from "$/modules/audio/states/index.ts";

type Store = ReturnType<typeof useStore>;
type Watcher = (time: number) => void;

const shared = new WeakMap<
	Store,
	{ watchers: Set<Watcher>; unsubscribe: () => void }
>();

/**
 * One playhead subscription for every word on screen. The playhead moves every
 * frame, and a subscription and a read per word cost far more than the
 * comparisons they were for.
 */
export function watchPlayhead(store: Store, watcher: Watcher) {
	let entry = shared.get(store);
	if (!entry) {
		const watchers = new Set<Watcher>();
		entry = {
			watchers,
			unsubscribe: store.sub(currentTimeAtom, () => {
				const time = store.get(currentTimeAtom);
				for (const each of watchers) each(time);
			}),
		};
		shared.set(store, entry);
	}
	const { watchers, unsubscribe } = entry;
	watchers.add(watcher);
	return () => {
		if (!watchers.delete(watcher) || watchers.size > 0) return;
		unsubscribe();
		shared.delete(store);
	};
}
