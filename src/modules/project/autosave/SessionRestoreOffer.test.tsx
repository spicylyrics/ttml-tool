// @vitest-environment jsdom
import { createStore, Provider } from "jotai";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "react-toastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { autosaveEnabledAtom } from "$/modules/settings/states";
import { isDirtyAtom, lyricLinesAtom, projectIdAtom } from "$/states/main";
import { newLyricLine } from "$/types/ttml";
import {
	clearRestoreAfterUpdate,
	getProjectList,
	type ProjectInfo,
} from "./autosave";
import { SessionRestoreOffer } from "./SessionRestoreOffer";

vi.mock("./autosave", () => ({
	getProjectList: vi.fn(),
	markProjectSaved: vi.fn(),
	clearRestoreAfterUpdate: vi.fn(async () => {}),
}));
vi.mock("$/hooks/useLoadAudio", () => ({
	useLoadAudio: () => ({ openAudioFile: vi.fn(), loadAudio: vi.fn() }),
}));
vi.mock("$/modules/project/folder-project/audio-io", () => ({
	readAudioFileAt: vi.fn(),
}));
vi.mock("react-toastify", () => ({
	toast: { info: vi.fn(), dismiss: vi.fn() },
}));

(
	globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const project = (over: Partial<ProjectInfo>): ProjectInfo => ({
	id: "song",
	name: "Song",
	lastModified: 1,
	latestState: { metadata: [], lyricLines: [newLyricLine()] },
	unsaved: true,
	...over,
});

async function launch(projects: ProjectInfo[], autosave: boolean) {
	vi.mocked(getProjectList).mockResolvedValue(projects);
	const store = createStore();
	store.set(autosaveEnabledAtom, autosave);
	const root = createRoot(document.createElement("div"));
	await act(async () =>
		root.render(
			<Provider store={store}>
				<SessionRestoreOffer />
			</Provider>,
		),
	);
	act(() => root.unmount());
	return store;
}

describe("restoring after an update", () => {
	beforeEach(() => {
		localStorage.clear();
		vi.mocked(toast.info).mockClear();
		vi.mocked(clearRestoreAfterUpdate).mockClear();
	});

	it.each([
		true,
		false,
	])("brings the work back as unsaved, once (autosave %s)", async (autosave) => {
		const store = await launch(
			[
				project({ id: "other", lastModified: 2 }),
				project({ restoreAfterUpdate: true }),
			],
			autosave,
		);
		expect(store.get(projectIdAtom)).toBe("song");
		expect(store.get(lyricLinesAtom).lyricLines).toHaveLength(1);
		expect(store.get(isDirtyAtom)).toBe(true);
		expect(clearRestoreAfterUpdate).toHaveBeenCalledWith("song");
	});

	it("still asks after an ordinary close", async () => {
		const store = await launch([project({})], true);
		expect(store.get(lyricLinesAtom).lyricLines).toHaveLength(0);
		expect(toast.info).toHaveBeenCalledOnce();
	});

	it("stays quiet with autosave off and no update", async () => {
		const store = await launch([project({})], false);
		expect(store.get(lyricLinesAtom).lyricLines).toHaveLength(0);
		expect(toast.info).not.toHaveBeenCalled();
	});
});
