import { readFileSync } from "node:fs";
import kuromoji, { type IpadicFeatures, type Tokenizer } from "kuromoji";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildJapaneseTokenizer } from "./japanese-dictionary";

const servePackageDictionary = () =>
	vi.stubGlobal("fetch", async (url: string) => {
		const name = url.slice(url.lastIndexOf("/") + 1);
		return new Response(readFileSync(`node_modules/kuromoji/dict/${name}`));
	});

describe("buildJapaneseTokenizer", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("reads lines the same way as kuromoji's own loader", async () => {
		servePackageDictionary();
		const [ours, theirs] = await Promise.all([
			buildJapaneseTokenizer(),
			new Promise<Tokenizer<IpadicFeatures>>((resolve, reject) => {
				kuromoji
					.builder({ dicPath: "node_modules/kuromoji/dict" })
					.build((error, built) => (error ? reject(error) : resolve(built)));
			}),
		]);
		// Known words, a Latin word and a made-up one for the unknown-word tables.
		const line = "君の名前を呼んでいたよ love ヴォルグァ 空は青かった";
		expect(ours.tokenize(line)).toEqual(theirs.tokenize(line));
	}, 60_000);

	it("fails when a file is missing, so a later try can load it", async () => {
		vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
		await expect(buildJapaneseTokenizer()).rejects.toThrow("HTTP 404");
	});
});
