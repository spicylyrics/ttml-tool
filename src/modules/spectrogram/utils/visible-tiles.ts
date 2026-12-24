import type { Dispatch, SetStateAction } from "react";
import {
	fitsTileCache,
	type useSpectrogramWorker,
} from "$/modules/spectrogram/hooks/useSpectrogramWorker.ts";
import type { TileComponentProps } from "../components/TileComponent.tsx";
import type { FrequencyScale, TopFrequency } from "./frequency-scale";

const TILE_DURATION_S = 5;
// The small sizes serve a zoomed-out view, where a whole song's tiles show
// at once and each covers only a few dozen pixels.
const LOD_WIDTHS = [128, 256, 512, 1024, 2048, 4096, 8192];

export function updateVisibleSpectrogramTiles({
	audioBuffer,
	scrollContainerRef,
	containerWidth,
	gain,
	dataHeight,
	requestTileIfNeeded,
	tileCache,
	palette,
	zoom,
	scrollLeft,
	fftSize,
	frequencyScale,
	topFrequency,
	setVisibleTiles,
}: {
	audioBuffer: AudioBuffer | null;
	scrollContainerRef: React.RefObject<HTMLDivElement | null>;
	containerWidth: number;
	gain: number;
	dataHeight: number;
	requestTileIfNeeded: ReturnType<
		typeof useSpectrogramWorker
	>["requestTileIfNeeded"];
	tileCache: ReturnType<typeof useSpectrogramWorker>["tileCache"];
	palette: { id: string };
	zoom: number;
	scrollLeft: number;
	fftSize: number;
	frequencyScale: FrequencyScale;
	topFrequency: TopFrequency;
	setVisibleTiles: Dispatch<SetStateAction<TileComponentProps[]>>;
}) {
	if (!audioBuffer || !scrollContainerRef.current || containerWidth <= 0) {
		setVisibleTiles((previous) => (previous.length === 0 ? previous : []));
		return;
	}

	const pixelsPerSecond = zoom;
	const tileDisplayWidthPx = TILE_DURATION_S * pixelsPerSecond;
	const totalTiles = Math.ceil(audioBuffer.duration / TILE_DURATION_S);

	const viewStart = scrollLeft;
	const viewEnd = viewStart + containerWidth;

	const firstVisibleIndex = Math.floor(viewStart / tileDisplayWidthPx);
	const lastVisibleIndex = Math.ceil(viewEnd / tileDisplayWidthPx);

	const newVisibleTiles: TileComponentProps[] = [];

	const currentPaletteId = palette.id;
	const targetLodWidth =
		LOD_WIDTHS.find((w) => w >= tileDisplayWidthPx) ||
		LOD_WIDTHS[LOD_WIDTHS.length - 1];
	const prefetch = targetLodWidth * dataHeight * 4 > 16 * 1024 * 1024 ? 1 : 2;
	const indices: number[] = [];
	for (
		let i = firstVisibleIndex - prefetch;
		i <= lastVisibleIndex + prefetch;
		i++
	) {
		if (i >= 0 && i < totalTiles) indices.push(i);
	}
	const center = (firstVisibleIndex + lastVisibleIndex) / 2;
	// Only what's on screen is drawn ahead for the track that isn't shown.
	const inView = (i: number) => i >= firstVisibleIndex && i < lastVisibleIndex;
	const drawAhead = fitsTileCache(
		indices.length + indices.filter(inView).length,
		targetLodWidth,
		dataHeight,
	);
	for (const i of [...indices].sort(
		(a, b) => Math.abs(a - center) - Math.abs(b - center),
	)) {
		requestTileIfNeeded(
			{
				tileIndex: i,
				startTime: i * TILE_DURATION_S,
				endTime: (i + 1) * TILE_DURATION_S,
				gain,
				height: dataHeight,
				tileWidthPx: targetLodWidth,
				paletteId: currentPaletteId,
				fftSize,
				frequencyScale,
				topFrequency,
			},
			drawAhead && inView(i),
		);
	}

	for (const i of indices) {
		const cacheId = `tile-${i}`;

		const cacheEntry = tileCache.current.get(cacheId);
		const currentBitmap = cacheEntry?.bitmap;

		newVisibleTiles.push({
			tileId: cacheId,
			left: i * tileDisplayWidthPx,
			width: tileDisplayWidthPx,
			height: dataHeight,
			canvasWidth: currentBitmap?.width || targetLodWidth,
			bitmap: currentBitmap,
		});
	}
	// Scrolling inside the same prefetched tile range only moves the outer
	// container. Keep the list identity so it does not schedule another render.
	setVisibleTiles((previous) =>
		previous.length === newVisibleTiles.length &&
		previous.every((tile, index) => {
			const next = newVisibleTiles[index];
			return (
				tile.tileId === next.tileId &&
				tile.left === next.left &&
				tile.width === next.width &&
				tile.height === next.height &&
				tile.canvasWidth === next.canvasWidth &&
				tile.bitmap === next.bitmap
			);
		})
			? previous
			: newVisibleTiles,
	);
}
