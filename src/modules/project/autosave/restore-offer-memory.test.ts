import { beforeEach, describe, expect, it, vi } from "vitest";
import {
	MAX_RESTORE_OFFERS,
	recordRestoreOffer,
	shouldOfferRestore,
} from "./restore-offer-memory";

const project = { id: "a", lastModified: 100 };

describe("restore offer memory", () => {
	beforeEach(() => {
		const store = new Map<string, string>();
		vi.stubGlobal("localStorage", {
			getItem: (key: string) => store.get(key) ?? null,
			setItem: (key: string, value: string) => void store.set(key, value),
			clear: () => store.clear(),
		});
	});

	it("offers an autosave nobody has seen", () => {
		expect(shouldOfferRestore(project)).toBe(true);
	});

	it("stops offering the same autosave after the limit", () => {
		for (let i = 0; i < MAX_RESTORE_OFFERS; i++) {
			expect(shouldOfferRestore(project)).toBe(true);
			recordRestoreOffer(project);
		}
		expect(shouldOfferRestore(project)).toBe(false);
	});

	it("offers again once the autosave has new work", () => {
		for (let i = 0; i < MAX_RESTORE_OFFERS; i++) recordRestoreOffer(project);
		expect(shouldOfferRestore({ ...project, lastModified: 101 })).toBe(true);
	});

	it("offers a different project and restarts its count", () => {
		for (let i = 0; i < MAX_RESTORE_OFFERS; i++) recordRestoreOffer(project);
		const other = { id: "b", lastModified: 100 };
		expect(shouldOfferRestore(other)).toBe(true);
		recordRestoreOffer(other);
		expect(shouldOfferRestore(other)).toBe(true);
		recordRestoreOffer(other);
		expect(shouldOfferRestore(other)).toBe(false);
	});

	it("treats unreadable storage as never offered", () => {
		localStorage.setItem("restoreOfferSeen", "{nope");
		expect(shouldOfferRestore(project)).toBe(true);
	});
});
