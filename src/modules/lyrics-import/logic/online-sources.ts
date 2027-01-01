import { GeniusApi } from "$/modules/genius/api/client";
import { LrcLibApi } from "$/modules/lrclib/api/client";
import type { LrcLibTrack } from "$/modules/lrclib/types";
import {
	looksLikeLyricsfile,
	lyricsfileText,
	readLyricsfile,
} from "$/modules/project/logic/lyricsfile";
import { lrcToPlainLyrics } from "$/utils/parse-lrc";

export type OnlineImportSource = "lrclib" | "genius";

/** Lyrics that come with their timing, as the text of a lyric file. */
export interface TimedLyrics {
	text: string;
	/** The format `text` is in, by file extension. */
	ext: "yaml" | "lrc";
	sync: "word" | "line";
}

/** A search hit from an online source. Picking one only fills the text area and metadata. */
export interface ImportTrack {
	source: OnlineImportSource;
	id: string | number;
	name: string;
	artist: string;
	album?: string;
	duration?: number;
	cover?: string;
	timed?: TimedLyrics;
	lyrics?: string;
	fetchLyrics?: () => Promise<string>;
}

export function timedLyricsOf(
	track: Pick<LrcLibTrack, "lyricsfile" | "syncedLyrics" | "hasWordSync">,
): TimedLyrics | undefined {
	const { lyricsfile, syncedLyrics, hasWordSync } = track;
	if (lyricsfile && (hasWordSync || syncedLyrics))
		return {
			text: lyricsfile,
			ext: "yaml",
			sync: hasWordSync ? "word" : "line",
		};
	return syncedLyrics
		? { text: syncedLyrics, ext: "lrc", sync: "line" }
		: undefined;
}

/** A Lyricsfile pasted into the import box, as if it was picked from LRCLIB. */
export function trackFromLyricsfile(text: string): ImportTrack | null {
	if (!looksLikeLyricsfile(text)) return null;
	try {
		const file = readLyricsfile(text);
		const lyrics = file && lyricsfileText(file);
		if (!lyrics) return null;
		const wordSynced = file.lines.some((line) => line.words.length > 0);
		return {
			source: "lrclib",
			id: "lyricsfile",
			name: file.title,
			artist: file.artist,
			album: file.album,
			lyrics,
			timed: file.lines.length
				? { text, ext: "yaml", sync: wordSynced ? "word" : "line" }
				: undefined,
		};
	} catch {
		// Broken YAML stays in the box as it was pasted.
		return null;
	}
}

export async function searchOnlineLyrics(
	source: OnlineImportSource,
	query: string,
	geniusApiKey: string,
): Promise<ImportTrack[]> {
	if (source === "lrclib") {
		return (await LrcLibApi.search(query)).map((track) => ({
			source,
			id: track.id,
			name: track.name,
			artist: track.artistName,
			album: track.albumName,
			duration: track.duration,
			timed: timedLyricsOf(track),
			lyrics:
				track.plainLyrics ||
				(track.syncedLyrics ? lrcToPlainLyrics(track.syncedLyrics) : ""),
		}));
	}
	const { hits } = (await GeniusApi.search(query, geniusApiKey)).response;
	return hits.map(({ result }) => ({
		source,
		id: result.id,
		name: result.title,
		artist: result.primary_artist.name,
		album: result.album?.name,
		cover: result.song_art_image_url || result.song_art_image_thumbnail_url,
		fetchLyrics: () => GeniusApi.getLyrics(result.id),
	}));
}
