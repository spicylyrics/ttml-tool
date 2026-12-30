import { describe, expect, it } from "vitest";
import { sortPickedFiles, stemOf } from "./picked-files";

const file = (name: string) => new File([""], name);

describe("sortPickedFiles", () => {
	it("takes one lyric file and one audio file from a mixed pick", () => {
		const picked = sortPickedFiles([file("song.MP3"), file("song.ttml")]);
		expect(picked.lyric?.name).toBe("song.ttml");
		expect(picked.audio?.song?.name).toBe("song.MP3");
		expect(picked.ignored).toBe(0);
	});

	it("counts extra files of either kind as left out", () => {
		const picked = sortPickedFiles([
			file("a.lrc"),
			file("b.ttml"),
			file("a.flac"),
			file("b.wav"),
			file("c.mp3"),
		]);
		expect(picked.lyric?.name).toBe("a.lrc");
		expect(picked.audio?.song?.name).toBe("a.flac");
		expect(picked.ignored).toBe(3);
	});

	it("handles a pick of only one kind", () => {
		expect(sortPickedFiles([file("x.ogg")])).toEqual({
			lyric: undefined,
			audio: { song: expect.objectContaining({ name: "x.ogg" }) },
			ignored: 0,
		});
		expect(sortPickedFiles([file("x.yrc")]).audio).toBeUndefined();
	});
});

describe("sortPickedFiles with stray files", () => {
	it("prefers a real lyric file over other files", () => {
		const picked = sortPickedFiles([
			file("package.json"),
			file("song.mp3"),
			file("song.ttml"),
		]);
		expect(picked.lyric?.name).toBe("song.ttml");
		expect(picked.audio?.song?.name).toBe("song.mp3");
		expect(picked.ignored).toBe(1);
	});

	it("still hands a lone unknown file on so it gets a clear refusal", () => {
		const picked = sortPickedFiles([file("package.json"), file("song.mp3")]);
		expect(picked.lyric?.name).toBe("package.json");
		expect(picked.audio?.song?.name).toBe("song.mp3");
	});
});

describe("stemOf", () => {
	it("reads the names stem separators write", () => {
		for (const name of [
			"vocals.wav",
			"Song (Vocals).flac",
			"1_Song_(Vocals).wav",
			"song_vocals_mdx.mp3",
			"Song - Acapella.mp3",
		])
			expect(stemOf(name), name).toBe("vocals");
		for (const name of [
			"no_vocals.wav",
			"Song (Instrumental).flac",
			"song_instrum.wav",
			"Song [Karaoke].mp3",
			"Song no vocals.mp3",
			"Song - Off Vocal.mp3",
		])
			expect(stemOf(name), name).toBe("instrumental");
	});

	it("leaves words that only contain one alone", () => {
		for (const name of ["Song.mp3", "Vocalise.mp3", "Instinct.flac"])
			expect(stemOf(name), name).toBeNull();
	});
});

describe("sortPickedFiles with stems", () => {
	const names = (files: string[]) => {
		const { audio, ignored } = sortPickedFiles(files.map(file));
		return {
			song: audio?.song?.name,
			vocals: audio?.vocals?.name,
			instrumental: audio?.instrumental?.name,
			ignored,
		};
	};

	it("tells a song from its vocals, whatever order they come in", () => {
		expect(names(["a (Vocals).wav", "a.mp3", "a.ttml"])).toEqual({
			song: "a.mp3",
			vocals: "a (Vocals).wav",
			instrumental: undefined,
			ignored: 0,
		});
	});

	it("leaves an instrumental out when the song is there", () => {
		expect(names(["a (Instrumental).wav", "a.mp3", "a (Vocals).wav"])).toEqual({
			song: "a.mp3",
			vocals: "a (Vocals).wav",
			instrumental: undefined,
			ignored: 1,
		});
	});

	it("keeps an instrumental aside to stand in for a missing song", () => {
		expect(names(["vocals.wav", "no_vocals.wav"])).toEqual({
			song: undefined,
			vocals: "vocals.wav",
			instrumental: "no_vocals.wav",
			ignored: 0,
		});
	});

	it("loads a lone file as the song, whatever its name", () => {
		expect(names(["Song (Vocals).mp3"]).song).toBe("Song (Vocals).mp3");
	});

	it("leaves two files whose names say nothing for the user", () => {
		const [a, b] = [file("track 1.mp3"), file("track 2.wav")];
		expect(sortPickedFiles([a, b, file("a.ttml")])).toMatchObject({
			audio: { unsure: [a, b] },
			ignored: 0,
		});
		expect(sortPickedFiles([a, file("Instrumental.wav"), b])).toEqual({
			lyric: undefined,
			audio: { unsure: [a, b] },
			ignored: 1,
		});
	});

	it("is sure once one name says it is the vocals", () => {
		for (const files of [
			["a.mp3", "vocals.wav"],
			["a.mp3", "b.mp3", "vocals.wav"],
		])
			expect(sortPickedFiles(files.map(file)).audio?.unsure).toBeUndefined();
	});

	it("counts a second vocals file as left out", () => {
		expect(names(["a.mp3", "vocals.wav", "a vocals 2.wav"]).ignored).toBe(1);
	});
});
