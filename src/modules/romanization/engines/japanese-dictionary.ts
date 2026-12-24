import type { IpadicFeatures, Tokenizer } from "kuromoji";

const DICT_PATH = `${import.meta.env.BASE_URL}kuromoji-dict/`;

/**
 * One dictionary file, unpacked by the browser's own gunzip. It works off the
 * main thread; kuromoji's built-in one is JavaScript and froze the page while
 * it unpacked about 100 MB.
 */
async function unpack(name: string) {
	const response = await fetch(`${DICT_PATH}${name}.dat.gz`);
	if (!response.ok || !response.body) {
		throw new Error(`Japanese dictionary ${name}: HTTP ${response.status}`);
	}
	return new Response(
		response.body.pipeThrough(new DecompressionStream("gzip")),
	).arrayBuffer();
}

const unpackAll = <const Names extends readonly string[]>(...names: Names) =>
	Promise.all(names.map(unpack)) as Promise<{
		[Index in keyof Names]: ArrayBuffer;
	}>;

/** Older webviews without DecompressionStream load it the slow way. */
async function buildWithBundledUnpacker() {
	const { default: kuromoji } = await import("kuromoji/build/kuromoji.js");
	return new Promise<Tokenizer<IpadicFeatures>>((resolve, reject) => {
		kuromoji.builder({ dicPath: DICT_PATH }).build((error, built) => {
			if (error) reject(error);
			else resolve(built);
		});
	});
}

export async function buildJapaneseTokenizer(): Promise<
	Tokenizer<IpadicFeatures>
> {
	if (typeof DecompressionStream === "undefined") {
		return buildWithBundledUnpacker();
	}
	const [
		{ default: DynamicDictionaries },
		{ default: KuromojiTokenizer },
		trie,
		tokens,
		[costs],
		unknown,
	] = await Promise.all([
		import("kuromoji/src/dict/DynamicDictionaries.js"),
		import("kuromoji/src/Tokenizer.js"),
		unpackAll("base", "check"),
		unpackAll("tid", "tid_pos", "tid_map"),
		unpackAll("cc"),
		unpackAll(
			"unk",
			"unk_pos",
			"unk_map",
			"unk_char",
			"unk_compat",
			"unk_invoke",
		),
	]);
	const dictionary = new DynamicDictionaries();
	const [base, check] = trie;
	dictionary.loadTrie(new Int32Array(base), new Int32Array(check));
	const [info, partsOfSpeech, targets] = tokens;
	dictionary.loadTokenInfoDictionaries(
		new Uint8Array(info),
		new Uint8Array(partsOfSpeech),
		new Uint8Array(targets),
	);
	dictionary.loadConnectionCosts(new Int16Array(costs));
	const [words, wordParts, wordMap, characters, compatible, invoke] = unknown;
	dictionary.loadUnknownDictionaries(
		new Uint8Array(words),
		new Uint8Array(wordParts),
		new Uint8Array(wordMap),
		new Uint8Array(characters),
		new Uint32Array(compatible),
		new Uint8Array(invoke),
	);
	return new KuromojiTokenizer(dictionary);
}
