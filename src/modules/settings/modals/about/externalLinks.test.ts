// @vitest-environment jsdom

import { open } from "@tauri-apps/plugin-shell";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getGuideUrl } from "$/modules/onboarding/logic";
import { openExternal } from "./externalLinks";

vi.mock("@tauri-apps/plugin-shell", () => ({ open: vi.fn() }));

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	vi.clearAllMocks();
});

describe("openExternal", () => {
	it("opens guide pages in the system browser on desktop", async () => {
		vi.stubEnv("TAURI_ENV_PLATFORM", "windows");
		const windowOpen = vi.spyOn(window, "open");
		const guideUrl = getGuideUrl("intro");

		await openExternal(guideUrl, "noopener,noreferrer");

		expect(open).toHaveBeenCalledWith(guideUrl);
		expect(windowOpen).not.toHaveBeenCalled();
	});

	it("opens guide pages in a new browser tab on the web", async () => {
		vi.stubEnv("TAURI_ENV_PLATFORM", undefined);
		const windowOpen = vi.spyOn(window, "open").mockReturnValue(null);
		const guideUrl = getGuideUrl("test");

		await openExternal(guideUrl, "noopener,noreferrer");

		expect(windowOpen).toHaveBeenCalledWith(
			guideUrl,
			"_blank",
			"noopener,noreferrer",
		);
		expect(open).not.toHaveBeenCalled();
	});

	it("keeps the default web window options for existing callers", async () => {
		vi.stubEnv("TAURI_ENV_PLATFORM", undefined);
		const windowOpen = vi.spyOn(window, "open").mockReturnValue(null);
		const url = "https://github.com/spicylyrics/ttml-tool";

		await openExternal(url);

		expect(windowOpen).toHaveBeenCalledWith(url, "_blank", undefined);
		expect(open).not.toHaveBeenCalled();
	});
});
