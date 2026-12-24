import { useAtomValue } from "jotai";
import { useCallback, useEffect, useRef, useState } from "react";
import { audioTracksAtom } from "$/modules/audio/states";
import { playbackSamples } from "$/modules/audio/utils/playback-samples";
import { LRUCache } from "$/modules/spectrogram/utils/lru-cache";
import type {
	SpectrogramWorker,
	TileGenerationParams,
	WorkerResponse,
} from "$/modules/spectrogram/workers/types";

const MAX_CACHED_TILES = 70;
const MAX_CACHED_BYTES = 128 * 1024 * 1024;
const MAX_PENDING_TILES = 32;
const MAX_IN_FLIGHT_TILES = 2;
const REQUEST_TIMEOUT_MS = 60_000;

/**
 * Whether this many tiles fit the cache. Past it, drawing tracks ahead would
 * push out tiles that are on screen, and those would push back.
 */
export const fitsTileCache = (count: number, width: number, height: number) =>
	count <= MAX_CACHED_TILES && count * width * height * 4 <= MAX_CACHED_BYTES;

export type TileEntry = {
	bitmap: ImageBitmap;
	width: number;
	height: number;
	gain: number;
	paletteId: string;
	fftSize?: number;
	frequencyScale?: string;
	topFrequency?: string;
};

type TileRequest = {
	params: TileGenerationParams;
	resolve: (bitmap: ImageBitmap) => void;
	reject: (error: Error) => void;
	timer?: ReturnType<typeof setTimeout>;
};

export class SpectrogramWorkerClient {
	private worker: SpectrogramWorker;
	private reqIdCounter = 0;
	private ready = false;
	private failure: Error | null = null;
	private pending = new Map<number, TileRequest>();
	private queued = new Map<number, TileRequest>();
	private initTimer: ReturnType<typeof setTimeout> | undefined;

	/** The worker takes ownership of any channel that isn't in shared memory. */
	constructor(channels: Float32Array[], sampleRate: number) {
		this.worker = new Worker(
			new URL("../workers/spectrogram.worker.ts", import.meta.url),
			{ type: "module" },
		);
		this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
			const msg = event.data;
			if (msg.type === "INIT_COMPLETE") {
				clearTimeout(this.initTimer);
				this.ready = true;
				this.drain();
			} else if (msg.type === "FATAL_ERROR") {
				this.terminate(new Error(msg.message));
			} else {
				const request = this.pending.get(msg.reqId);
				if (request) {
					clearTimeout(request.timer);
					this.pending.delete(msg.reqId);
					if (msg.type === "TILE_READY") request.resolve(msg.imageBitmap);
					else request.reject(new Error(msg.message));
				} else if (msg.type === "TILE_READY") msg.imageBitmap.close();
				this.drain();
			}
		};
		this.worker.onerror = (event) =>
			this.terminate(new Error(event.message || "Spectrogram worker failed"));
		this.worker.onmessageerror = () =>
			this.terminate(new Error("Invalid spectrogram worker response"));
		this.initTimer = setTimeout(
			() => this.terminate(new Error("Spectrogram initialization timed out")),
			REQUEST_TIMEOUT_MS,
		);
		this.worker.postMessage(
			{ type: "INIT", channels, sampleRate, generation: 0 },
			channels.flatMap(({ buffer }) =>
				buffer instanceof ArrayBuffer ? [buffer] : [],
			),
		);
	}

	/** Once failed, a client answers nothing more; make a new one to try again. */
	get failed() {
		return this.failure !== null;
	}

	private drain() {
		if (!this.ready || this.failure) return;
		while (this.pending.size < MAX_IN_FLIGHT_TILES && this.queued.size > 0) {
			const entry = this.queued.entries().next().value;
			if (!entry) break;
			const [reqId, request] = entry;
			this.queued.delete(reqId);
			this.pending.set(reqId, request);
			request.timer = setTimeout(
				() => this.terminate(new Error("Spectrogram tile timed out")),
				REQUEST_TIMEOUT_MS,
			);
			this.worker.postMessage({
				type: "GET_TILE",
				reqId,
				params: request.params,
			});
		}
	}

	getTile(params: TileGenerationParams): Promise<ImageBitmap> {
		if (this.failure) return Promise.reject(this.failure);
		return new Promise((resolve, reject) => {
			for (const [id, request] of this.queued) {
				if (request.params.tileIndex === params.tileIndex) {
					request.reject(new Error("Spectrogram request superseded"));
					this.queued.delete(id);
				}
			}
			if (this.queued.size >= MAX_PENDING_TILES) {
				const oldest = this.queued.entries().next().value;
				if (oldest) {
					oldest[1].reject(new Error("Spectrogram request superseded"));
					this.queued.delete(oldest[0]);
				}
			}
			this.queued.set(this.reqIdCounter++, { params, resolve, reject });
			this.drain();
		});
	}

	cancelQueued() {
		for (const request of this.queued.values())
			request.reject(new Error("Spectrogram request superseded"));
		this.queued.clear();
	}

	setPalette(palette: Uint8Array) {
		if (!this.failure)
			this.worker.postMessage({ type: "SET_PALETTE", palette });
	}

	terminate(error = new Error("Spectrogram worker disposed")) {
		if (this.failure) return;
		this.failure = error;
		this.ready = false;
		clearTimeout(this.initTimer);
		this.worker.terminate();
		for (const request of [...this.pending.values(), ...this.queued.values()]) {
			clearTimeout(request.timer);
			request.reject(error);
		}
		this.pending.clear();
		this.queued.clear();
	}
}

/** One track's worker, kept while the track is loaded so a switch is instant. */
type TrackSpectrogram = {
	id: number;
	client: SpectrogramWorkerClient;
	/** What tiles were last asked for with; a change drops those in flight. */
	configuration: string;
	revision: number;
	activeRequests: Map<string, object>;
};

export const useSpectrogramWorker = (
	audioBuffer: AudioBuffer | null,
	paletteData: Uint8Array,
) => {
	const { song, vocals } = useAtomValue(audioTracksAtom);
	const songBuffer = song?.buffer;
	const vocalsBuffer = vocals?.buffer;
	const tracks = useRef(new Map<AudioBuffer, TrackSpectrogram>());
	const nextId = useRef(0);
	// Set during render, so a switch paints the other track's tiles at once.
	const shown = useRef(audioBuffer);
	shown.current = audioBuffer;
	// One cache for every track, so a second track doesn't double the memory.
	const cache = useRef(
		new LRUCache<string, TileEntry>(
			MAX_CACHED_TILES,
			(_key, entry) => entry.bitmap.close(),
			MAX_CACHED_BYTES,
			(entry) => entry.width * entry.height * 4,
		),
	);
	/** The shown track's tiles. */
	const tileCache = useRef({
		get: (key: string) => {
			const track = shown.current && tracks.current.get(shown.current);
			return track ? cache.current.get(`${track.id}:${key}`) : undefined;
		},
	});
	const [lastTileTimestamp, setLastTileTimestamp] = useState(0);
	const paletteDataRef = useRef(paletteData);

	useEffect(() => {
		paletteDataRef.current = paletteData;
		cache.current.clear();
		for (const track of tracks.current.values()) {
			track.revision++;
			track.activeRequests.clear();
			track.client.cancelQueued();
			track.client.setPalette(paletteData);
		}
		setLastTileTimestamp((value) => value + 1);
	}, [paletteData]);

	useEffect(() => {
		const loaded = new Set(
			[audioBuffer, songBuffer, vocalsBuffer].filter((buffer) => !!buffer),
		);
		for (const [buffer, track] of tracks.current) {
			if (loaded.has(buffer)) continue;
			track.client.terminate();
			tracks.current.delete(buffer);
			cache.current.clear();
		}
		for (const buffer of loaded) {
			// A worker that failed gets another try on each switch, so it can't loop.
			const loadedTrack = tracks.current.get(buffer);
			if (loadedTrack && !loadedTrack.client.failed) continue;
			const client = new SpectrogramWorkerClient(
				playbackSamples(buffer).channels,
				buffer.sampleRate,
			);
			client.setPalette(paletteDataRef.current);
			tracks.current.set(buffer, {
				id: nextId.current++,
				client,
				configuration: "",
				revision: 0,
				activeRequests: new Map(),
			});
		}
		setLastTileTimestamp((value) => value + 1);
	}, [audioBuffer, songBuffer, vocalsBuffer]);

	useEffect(
		() => () => {
			for (const track of tracks.current.values()) track.client.terminate();
			tracks.current.clear();
			cache.current.clear();
		},
		[],
	);

	const requestTile = useCallback(
		async (buffer: AudioBuffer, params: TileGenerationParams) => {
			const track = tracks.current.get(buffer);
			if (!track) return;
			const { client, activeRequests } = track;
			const config = `${params.tileWidthPx}:${params.height}:${params.gain}:${params.paletteId}:${params.fftSize ?? 1024}:${params.frequencyScale ?? "linear"}:${params.topFrequency ?? "full"}`;
			if (track.configuration !== config) {
				track.configuration = config;
				track.revision++;
				client.cancelQueued();
				activeRequests.clear();
			}
			const revision = track.revision;
			const current = () =>
				tracks.current.get(buffer) === track && track.revision === revision;
			const requestKey = `tile-${params.tileIndex}`;
			const cacheKey = `${track.id}:${requestKey}`;
			const entry = cache.current.get(cacheKey);
			if (
				entry &&
				entry.width >= params.tileWidthPx &&
				entry.height === params.height &&
				entry.gain === params.gain &&
				entry.paletteId === params.paletteId &&
				entry.fftSize === params.fftSize &&
				entry.frequencyScale === params.frequencyScale &&
				entry.topFrequency === params.topFrequency
			)
				return;
			if (activeRequests.has(requestKey)) return;
			const identity = {};
			activeRequests.set(requestKey, identity);
			try {
				const bitmap = await client.getTile(params);
				if (!current()) {
					bitmap.close();
					return;
				}
				cache.current.set(cacheKey, {
					bitmap,
					width: params.tileWidthPx,
					height: params.height,
					gain: params.gain,
					paletteId: params.paletteId,
					fftSize: params.fftSize,
					frequencyScale: params.frequencyScale,
					topFrequency: params.topFrequency,
				});
				// A tile drawn ahead for a hidden track changes nothing on screen.
				if (shown.current === buffer)
					setLastTileTimestamp((value) => value + 1);
			} catch (error) {
				if (
					current() &&
					error instanceof Error &&
					error.message !== "Spectrogram request superseded"
				)
					console.error("Spectrogram tile failed", error);
			} finally {
				if (activeRequests.get(requestKey) === identity)
					activeRequests.delete(requestKey);
			}
		},
		[],
	);

	const requestTileIfNeeded = useCallback(
		(params: TileGenerationParams, drawAhead = false) => {
			const current = shown.current;
			if (!current) return;
			requestTile(current, params);
			if (!drawAhead) return;
			// The other track's copy of this stretch, ready before the switch.
			for (const buffer of tracks.current.keys())
				if (buffer !== current) requestTile(buffer, params);
		},
		[requestTile],
	);

	return { tileCache, requestTileIfNeeded, lastTileTimestamp };
};
