import { describe, expect, it } from "vitest";
import {
	emptyDoc,
	MAX_SONG_TEXTS,
	openDoc,
	readDoc,
	transcriptSong,
	writeDoc,
} from "./transcript-store";

const memory = (limit = Number.POSITIVE_INFINITY) => {
	const items = new Map<string, string>();
	const size = () =>
		[...items].reduce((n, [k, v]) => n + k.length + v.length, 0);
	return {
		items,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => {
			const old = items.get(key);
			items.set(key, value);
			if (size() <= limit) return;
			if (old === undefined) items.delete(key);
			else items.set(key, old);
			throw new Error("QuotaExceededError");
		},
		removeItem: (key: string) => {
			items.delete(key);
		},
	};
};

type Storage = ReturnType<typeof memory>;
const writeText = (storage: Storage, id: string | undefined, text: string) =>
	writeDoc(storage, id, { ...emptyDoc(), original: text });
const readText = (storage: Storage, id: string | undefined) =>
	readDoc(storage, id).original;
const openText = (storage: Storage, id: string | undefined) =>
	openDoc(storage, id).original;

const file = new File(["audio"], "song.mp3");

describe("transcriptSong", () => {
	it("goes by tags, so another copy of the track matches", () => {
		const tags = { title: "Title", artist: "Artist" };
		const other = new File(["a different encode"], "other.flac");
		expect(transcriptSong(file, tags)?.id).toBe(
			transcriptSong(other, { title: " title ", artist: "ARTIST" })?.id,
		);
		expect(transcriptSong(file, tags)?.name).toBe("Artist - Title");
	});

	it("falls back to the file's name and size", () => {
		expect(transcriptSong(file, {})).toEqual({
			id: 'file:["song.mp3",5]',
			name: "song.mp3",
		});
		expect(transcriptSong(file, { title: "Only a title" })?.name).toBe(
			"song.mp3",
		);
	});

	it("waits for the tags and for audio", () => {
		expect(transcriptSong(file, null)).toBeUndefined();
		expect(transcriptSong(new Blob([]), {})).toBeUndefined();
	});
});

describe("transcript storage", () => {
	it("keeps one text per song", () => {
		const storage = memory();
		writeText(storage, "a", "First");
		writeText(storage, "b", "Second");
		expect(readText(storage, "a")).toBe("First");
		expect(readText(storage, "b")).toBe("Second");
		expect(readText(storage, undefined)).toBe("");
	});

	it("moves text typed before any audio to the first song without its own", () => {
		const storage = memory();
		writeText(storage, "old", "Saved");
		writeText(storage, undefined, "Typed early");
		expect(openText(storage, "old")).toBe("Saved");
		expect(readText(storage, undefined)).toBe("Typed early");
		expect(openText(storage, "new")).toBe("Typed early");
		expect(openText(storage, "new")).toBe("Typed early");
		expect(readText(storage, undefined)).toBe("");
	});

	it("keeps a song's singers, and reads text saved without them", () => {
		const storage = memory();
		const doc = { original: "", singers: [{ name: "歌手", roman: "Kashu" }] };
		writeDoc(storage, "a", doc);
		expect(readDoc(storage, "a")).toEqual(doc);
		storage.items.set("transcriptionMode.song:b", "[Chorus]\nHi");
		expect(readText(storage, "b")).toBe("[Chorus]\nHi");
	});

	it("forgets an emptied text", () => {
		const storage = memory();
		writeText(storage, "a", "First");
		writeText(storage, "a", "");
		expect(storage.items.size).toBe(1);
		expect(storage.items.get("transcriptionMode.songs")).toBe("[]");
	});

	it("drops the least recently written beyond the cap", () => {
		const storage = memory();
		for (let i = 0; i < MAX_SONG_TEXTS; i++) writeText(storage, `${i}`, "x");
		writeText(storage, "0", "still in use");
		writeText(storage, "extra", "x");
		expect(readText(storage, "0")).toBe("still in use");
		expect(readText(storage, "1")).toBe("");
		expect(readText(storage, "2")).toBe("x");
	});

	it("makes room when storage is full, and says when it can't", () => {
		const storage = memory(350);
		writeText(storage, "a", "x".repeat(150));
		expect(writeText(storage, "b", "y".repeat(150))).toBe(true);
		expect(readText(storage, "a")).toBe("");
		expect(writeText(storage, "b", "z".repeat(500))).toBe(false);
		expect(readText(storage, "b")).toBe("y".repeat(150));
	});

	it("keeps the draft when it can't be moved", () => {
		const storage = memory(100);
		writeText(storage, undefined, "d".repeat(50));
		expect(openText(storage, "new")).toBe("d".repeat(50));
		expect(readText(storage, undefined)).toBe("d".repeat(50));
	});
});

describe("ignored problems", () => {
	it("are kept with the song's text", () => {
		const storage = new Map<string, string>();
		const area = {
			getItem: (key: string) => storage.get(key) ?? null,
			setItem: (key: string, value: string) => void storage.set(key, value),
			removeItem: (key: string) => void storage.delete(key),
		};
		writeDoc(area, "song", {
			original: "hello",
			singers: [],
			ignored: ["lineStart|hello"],
		});
		expect(readDoc(area, "song").ignored).toEqual(["lineStart|hello"]);
		expect(readDoc(area, "other").ignored).toBeUndefined();
	});
});
