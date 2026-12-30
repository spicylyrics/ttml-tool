import { createStore } from "jotai";
import { describe, expect, it, vi } from "vitest";
import { currentTimeAtom } from "$/modules/audio/states/index.ts";
import { watchPlayhead } from "./playhead-watch";

describe("watchPlayhead", () => {
	it("shares one subscription and ends it with the last watcher", () => {
		const store = createStore();
		const subscribe = vi.spyOn(store, "sub");
		const [first, second] = [vi.fn(), vi.fn()];
		const stopFirst = watchPlayhead(store, first);
		const stopSecond = watchPlayhead(store, second);
		expect(subscribe).toHaveBeenCalledTimes(1);

		store.set(currentTimeAtom, 500);
		expect(first).toHaveBeenCalledExactlyOnceWith(500);
		expect(second).toHaveBeenCalledExactlyOnceWith(500);

		stopFirst();
		store.set(currentTimeAtom, 600);
		expect(first).toHaveBeenCalledTimes(1);
		expect(second).toHaveBeenLastCalledWith(600);

		stopSecond();
		const third = vi.fn();
		const stopThird = watchPlayhead(store, third);
		// A second call of an old cleanup must not end the new subscription.
		stopSecond();
		store.set(currentTimeAtom, 700);
		expect(third).toHaveBeenCalledExactlyOnceWith(700);
		expect(second).toHaveBeenCalledTimes(2);
		stopThird();
	});
});
