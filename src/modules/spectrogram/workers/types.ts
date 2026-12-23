import type { FrequencyScale, TopFrequency } from "../utils/frequency-scale";

export interface TileGenerationParams {
	tileIndex: number;
	startTime: number;
	endTime: number;
	gain: number;
	height: number;
	tileWidthPx: number;
	paletteId: string;
	fftSize?: number;
	frequencyScale?: FrequencyScale;
	topFrequency?: TopFrequency;
}

export type WorkerRequest =
	| {
			type: "INIT";
			channels: Float32Array[];
			sampleRate: number;
			generation: number;
	  }
	| { type: "SET_PALETTE"; palette: Uint8Array }
	| { type: "GET_TILE"; reqId: number; params: TileGenerationParams };

export type WorkerResponse =
	| { type: "FATAL_ERROR"; message: string }
	| { type: "INIT_COMPLETE"; generation: number }
	| { type: "TILE_READY"; reqId: number; imageBitmap: ImageBitmap }
	| { type: "ERROR"; reqId: number; message: string };

export interface SpectrogramWorker extends Omit<Worker, "postMessage"> {
	postMessage(message: WorkerRequest, transfer?: Transferable[]): void;
}

export type SpectrogramWorkerScope = Omit<
	DedicatedWorkerGlobalScope,
	"postMessage" | "onmessage"
> & {
	postMessage(message: WorkerResponse, transfer?: Transferable[]): void;
	onmessage:
		| ((this: SpectrogramWorkerScope, ev: MessageEvent<WorkerRequest>) => void)
		| null;
};
