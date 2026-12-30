declare module "kuromoji/src/dict/DynamicDictionaries.js" {
	/** The dictionary tables, filled from the unpacked files. */
	export default class DynamicDictionaries {
		loadTrie(base: Int32Array, check: Int32Array): void;
		loadTokenInfoDictionaries(
			info: Uint8Array,
			partsOfSpeech: Uint8Array,
			targets: Uint8Array,
		): void;
		loadConnectionCosts(costs: Int16Array): void;
		loadUnknownDictionaries(
			words: Uint8Array,
			partsOfSpeech: Uint8Array,
			targets: Uint8Array,
			characters: Uint8Array,
			compatibleCharacters: Uint32Array,
			invoke: Uint8Array,
		): void;
	}
}

declare module "kuromoji/src/Tokenizer.js" {
	import type { IpadicFeatures, Tokenizer } from "kuromoji";
	const KuromojiTokenizer: new (
		dictionary: import("kuromoji/src/dict/DynamicDictionaries.js").default,
	) => Tokenizer<IpadicFeatures>;
	export default KuromojiTokenizer;
}

declare module "kuromoji/build/kuromoji.js" {
	import kuromoji from "kuromoji";
	export default kuromoji;
}

declare module "kuroshiro/lib/util" {
	export function kanaToRomaji(
		kana: string,
		system: "nippon" | "passport" | "hepburn",
	): string;
}
