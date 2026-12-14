/*
 * Where transcripts are kept: one entry per song in local storage, plus one for
 * text typed before any audio is loaded. None of it goes into the TTML.
 */
import type { SongMetadata } from "$/modules/project/logic/song-metadata";

/** Text typed with no audio loaded. */
const DRAFT_KEY = "transcriptionMode.draft";
const SONG_PREFIX = "transcriptionMode.song:";
/** Song ids, most recently written first. */
const ORDER_KEY = "transcriptionMode.songs";

/** The oldest texts beyond this are dropped. */
export const MAX_SONG_TEXTS = 100;

export interface TranscriptSong {
	id: string;
	/** What to call it on screen. */
	name: string;
}

/**
 * Which song a transcript belongs to: its tags, so another copy of the same
 * track finds it, and without them the file's name and size. Undefined with no
 * audio, or while its tags are still being read (`tags` is null).
 */
export function transcriptSong(
	audio: Blob,
	tags: SongMetadata | null,
): TranscriptSong | undefined {
	if (!audio.size || !tags) return;
	const title = tags.title?.trim();
	const artist = tags.artist?.trim();
	if (title && artist)
		return {
			id: `tags:${JSON.stringify([artist.toLowerCase(), title.toLowerCase()])}`,
			name: `${artist} - ${title}`,
		};
	const fileName = audio instanceof File ? audio.name : "";
	return {
		id: `file:${JSON.stringify([fileName, audio.size])}`,
		name: fileName,
	};
}

type TextStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const keyOf = (id: string | undefined) =>
	id === undefined ? DRAFT_KEY : SONG_PREFIX + id;

const readOrder = (storage: TextStorage): string[] => {
	try {
		const order = JSON.parse(storage.getItem(ORDER_KEY) ?? "[]");
		return Array.isArray(order) ? order : [];
	} catch {
		return [];
	}
};

export const readText = (storage: TextStorage, id: string | undefined) =>
	storage.getItem(keyOf(id)) ?? "";

/** Saves a text, or forgets it when empty. False if it couldn't be saved. */
export function writeText(
	storage: TextStorage,
	id: string | undefined,
	text: string,
): boolean {
	const others = readOrder(storage).filter((other) => other !== id);
	const order =
		id === undefined ? others : text ? [id, ...others] : [...others];
	const dropOldest = () => {
		const oldest = order.pop();
		if (oldest !== undefined) storage.removeItem(keyOf(oldest));
	};
	while (order.length > MAX_SONG_TEXTS) dropOldest();

	for (;;) {
		try {
			if (text) storage.setItem(keyOf(id), text);
			else storage.removeItem(keyOf(id));
			if (id !== undefined) storage.setItem(ORDER_KEY, JSON.stringify(order));
			return true;
		} catch {
			// Out of room: give up older songs first, never the one being typed.
			if (order.length === 0 || (order.length === 1 && order[0] === id))
				return false;
			dropOldest();
		}
	}
}

/**
 * The text to show for a song. Text typed before any audio was loaded moves to
 * the first song opened that has none of its own, so it doesn't disappear.
 */
export function openText(storage: TextStorage, id: string | undefined): string {
	const text = readText(storage, id);
	if (text || id === undefined) return text;
	const draft = readText(storage, undefined);
	if (draft && writeText(storage, id, draft)) storage.removeItem(DRAFT_KEY);
	return draft;
}
