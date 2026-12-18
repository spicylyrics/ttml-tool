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
	/** The tags, when the file has both. */
	title?: string;
	artist?: string;
}

/** Someone who sings, as written on the original and on a romanized page. */
export interface Singer {
	name: string;
	/** Empty when the two are the same. */
	roman: string;
}

/** A text that follows the original row for row. */
export interface ParallelText {
	text: string;
	/** The original it was last matched to. */
	base: string;
}

export type TranscriptView = "original" | "romanization" | "translation";

/** Everything kept for one song. */
export interface TranscriptDoc {
	original: string;
	singers: Singer[];
	romanization?: ParallelText;
	translation?: ParallelText;
	/** Problems hidden for this song, as `problemKey` gives them. */
	ignored?: string[];
}

export const emptyDoc = (): TranscriptDoc => ({ original: "", singers: [] });

const isEmpty = (doc: TranscriptDoc) =>
	!doc.original &&
	!doc.singers.length &&
	!doc.romanization?.text &&
	!doc.translation?.text;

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
			title,
			artist,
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

const isSinger = (value: unknown): value is Singer =>
	typeof (value as Singer)?.name === "string" &&
	typeof (value as Singer).roman === "string";

const parallelOf = (value: unknown): ParallelText | undefined => {
	const { text, base } = (value ?? {}) as ParallelText;
	return typeof text === "string" && typeof base === "string"
		? { text, base }
		: undefined;
};

export function readDoc(
	storage: TextStorage,
	id: string | undefined,
): TranscriptDoc {
	const saved = storage.getItem(keyOf(id));
	if (saved === null) return emptyDoc();
	try {
		const doc = JSON.parse(saved);
		if (typeof doc?.original === "string") {
			const ignored = Array.isArray(doc.ignored)
				? doc.ignored.filter((key: unknown) => typeof key === "string")
				: [];
			return {
				original: doc.original,
				singers: Array.isArray(doc.singers) ? doc.singers.filter(isSinger) : [],
				romanization: parallelOf(doc.romanization),
				translation: parallelOf(doc.translation),
				...(ignored.length ? { ignored } : {}),
			};
		}
	} catch {}
	// Saved before an entry held more than the text.
	return { ...emptyDoc(), original: saved };
}

/** Parts with nothing in them are left out. */
const write = (doc: TranscriptDoc) =>
	JSON.stringify(doc, (_key, value) =>
		Array.isArray(value) && !value.length ? undefined : value,
	);

/** Saves a song's entry, or forgets it when empty. False if it couldn't be. */
export function writeDoc(
	storage: TextStorage,
	id: string | undefined,
	doc: TranscriptDoc,
): boolean {
	const kept = !isEmpty(doc);
	const others = readOrder(storage).filter((other) => other !== id);
	const order = id !== undefined && kept ? [id, ...others] : others;
	const dropOldest = () => {
		const oldest = order.pop();
		if (oldest !== undefined) storage.removeItem(keyOf(oldest));
	};
	while (order.length > MAX_SONG_TEXTS) dropOldest();

	for (;;) {
		try {
			if (kept) storage.setItem(keyOf(id), write(doc));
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
 * What to show for a song. Text typed before any audio was loaded moves to the
 * first song opened that has nothing of its own, so it doesn't disappear.
 */
export function openDoc(
	storage: TextStorage,
	id: string | undefined,
): TranscriptDoc {
	const doc = readDoc(storage, id);
	if (!isEmpty(doc) || id === undefined) return doc;
	const draft = readDoc(storage, undefined);
	if (!isEmpty(draft) && writeDoc(storage, id, draft))
		storage.removeItem(DRAFT_KEY);
	return draft;
}
