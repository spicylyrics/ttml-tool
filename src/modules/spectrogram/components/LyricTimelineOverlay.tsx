import { useAtom, useAtomValue, useSetAtom } from "jotai";
import type { FC } from "react";
import { memo, useContext, useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
	audioPlayingAtom,
	currentTimeAtom,
} from "$/modules/audio/states/index.ts";
import { lineDisplayNumbersAtom } from "$/modules/lyric-editor/states/document-structure.ts";
import {
	type ProcessedLyricLine,
	processedLyricLinesAtom,
} from "$/modules/segmentation/utils/segment-processing.ts";
import {
	previewLineAtom,
	type TimelineDragOperation,
	timelineDragAtom,
} from "$/modules/spectrogram/states/dnd.ts";
import {
	spectrogramScrollLeftAtom,
	spectrogramZoomAtom,
} from "$/modules/spectrogram/states/index.ts";
import { spectrogramLanesEnabledAtom } from "$/modules/spectrogram/states/lanes.ts";
import {
	buildLaneBoundaries,
	createLaneLayout,
	isTouchingLaneEnd,
	isTouchingLaneStart,
	type LaneSlots,
	layoutLanes,
} from "$/modules/spectrogram/utils/lanes.ts";
import { getUpdatedLineForMergedEnd } from "$/modules/spectrogram/utils/line-end-handles.ts";
import { pickNumberedLines } from "$/modules/spectrogram/utils/line-number-labels.ts";
import {
	commitUpdatedLine,
	getUpdatedLineForDivider,
	getUpdatedLineForLinePan,
	getUpdatedLineForWordPan,
} from "$/modules/spectrogram/utils/timeline-mutations.ts";
import { WORD_DETAIL_MIN_ZOOM } from "$/modules/spectrogram/utils/zoom.ts";
import {
	timeShiftPreviewActiveAtom,
	timeShiftPreviewCustomRangeAtom,
	timeShiftPreviewOffsetAtom,
	timeShiftPreviewScopeAtom,
} from "$/states/dialogs.ts";
import {
	selectedLinesAtom,
	showUnselectedLinesAtom,
	ToolMode,
	toolModeAtom,
} from "$/states/main.ts";
import { globalStore } from "$/states/store.ts";
import { type LineEndLabels, LyricLineSegment } from "./LyricLineSegment";
import styles from "./LyricTimelineOverlay.module.css";
import { SpectrogramContext } from "./SpectrogramContext.ts";

interface LyricTimelineOverlayProps {
	clientWidth: number;
	hiddenLineIds?: Set<string> | null;
}

const NO_SLOTS: LaneSlots = new Map();
const SNAP_THRESHOLD_PX = 7;
/** A press has to travel this far before it counts as a drag, so a shaky click edits nothing. */
const DRAG_THRESHOLD_PX = 4;

const LyricTimelineOverlayImpl: FC<LyricTimelineOverlayProps> = ({
	clientWidth,
	hiddenLineIds,
}) => {
	const processedLines = useAtomValue(processedLyricLinesAtom);
	const displayNumbers = useAtomValue(lineDisplayNumbersAtom);
	// Same numbers as the editor's line list; both follow the lyric line order.
	const lineNumbers = useMemo(
		() =>
			new Map(
				processedLines.map((line, index) => [line.id, displayNumbers[index]]),
			),
		[processedLines, displayNumbers],
	);
	const previewLine = useAtomValue(previewLineAtom);
	const { t } = useTranslation();
	const lineEndLabels = useMemo<LineEndLabels>(
		() => ({
			merged: t(
				"spectrogramLineEnds.mergedHandle",
				"Line and last word end. Alt-drag to move only one.",
			),
			word: t("spectrogramLineEnds.wordEndHandle", "Last word end"),
			line: t("spectrogramLineEnds.lineEndHandle", "Line end"),
		}),
		[t],
	);
	const [timelineDrag, setTimelineDrag] = useAtom(timelineDragAtom);
	const setPreviewLine = useSetAtom(previewLineAtom);
	useEffect(() => () => setTimelineDrag(null), [setTimelineDrag]);
	const snapTargetsMs = useRef<number[]>([]);
	const { scrollContainerRef, zoom } = useContext(SpectrogramContext);
	const scrollLeft = useAtomValue(spectrogramScrollLeftAtom);

	const showUnselectedLines = useAtomValue(showUnselectedLinesAtom);
	const selectedLines = useAtomValue(selectedLinesAtom);
	const previewActive = useAtomValue(timeShiftPreviewActiveAtom);
	const previewOffset = useAtomValue(timeShiftPreviewOffsetAtom);
	const previewScope = useAtomValue(timeShiftPreviewScopeAtom);
	const previewRange = useAtomValue(timeShiftPreviewCustomRangeAtom);
	// Committed lines only: a drag preview changes rows once it's let go.
	const layOutLanes = useMemo(() => createLaneLayout(), []);
	const lanesEnabled = useAtomValue(spectrogramLanesEnabledAtom);
	const playing = useAtomValue(audioPlayingAtom);
	// Rows wait for a pause during a sync pass, so key presses never move them.
	const holdRows = useAtomValue(toolModeAtom) === ToolMode.Sync && playing;
	const allSlots = useMemo(
		() => (lanesEnabled ? layOutLanes(processedLines, holdRows) : NO_SLOTS),
		[lanesEnabled, layOutLanes, processedLines, holdRows],
	);
	// A time shift preview can draw unselected lines even while they're hidden.
	const ghostsShowUnselected =
		previewActive && previewOffset !== 0 && previewScope !== "selected";
	const onlySelected = !showUnselectedLines && !ghostsShowUnselected;
	// Stays the same list while every line shows, so selecting costs nothing.
	const rowLines = useMemo(
		() =>
			onlySelected
				? processedLines.filter((line) => selectedLines.has(line.id))
				: processedLines,
		[onlySelected, processedLines, selectedLines],
	);
	// Not held in a sync pass: the next line would get the last one's rows.
	const slots = useMemo(
		() => (onlySelected && lanesEnabled ? layoutLanes(rowLines) : allSlots),
		[onlySelected, lanesEnabled, rowLines, allSlots],
	);
	const boundaries = useMemo(
		() => buildLaneBoundaries(rowLines, slots),
		[rowLines, slots],
	);
	/** A line's share of the height, when it has to share it. */
	const laneStyleOf = (id: string) => {
		const slot = slots.get(id);
		return (
			slot && { top: (slot.row * 100) / slot.rows, height: 100 / slot.rows }
		);
	};

	useEffect(() => {
		if (!timelineDrag) {
			return;
		}

		let lockedGapDirection: "left" | "right" | null = null;

		// Scroll and zoom are read live, not from the render, so wheeling mid-drag
		// keeps the dragged item under the cursor instead of restarting the drag.
		const mouseTimeMs = (
			clientX: number,
			zoom = globalStore.get(spectrogramZoomAtom),
		) => {
			const container = scrollContainerRef.current;
			if (!container) return null;
			const mouseXPx = clientX - container.getBoundingClientRect().left;
			return (
				((globalStore.get(spectrogramScrollLeftAtom) + mouseXPx) / zoom) * 1000
			);
		};

		const dividerStartMouseTimeMs =
			timelineDrag.type === "divider"
				? mouseTimeMs(timelineDrag.startX, timelineDrag.zoom)
				: null;

		// Where the press began. Dividers record it; words and lines are
		// recovered from the time under the pointer when they were grabbed.
		const dragStartClientX = (() => {
			if (timelineDrag.type === "divider") return timelineDrag.startX;
			const container = scrollContainerRef.current;
			if (!container) return null;
			return (
				container.getBoundingClientRect().left +
				(timelineDrag.initialMouseTimeMS / 1000) *
					globalStore.get(spectrogramZoomAtom) -
				globalStore.get(spectrogramScrollLeftAtom)
			);
		})();
		let armed = false;

		let lastPointer: { clientX: number; shiftKey: boolean } | null = null;

		const updatePreview = (clientX: number, shiftKey: boolean) => {
			const zoom = globalStore.get(spectrogramZoomAtom);
			const currentMouseTimeMS = mouseTimeMs(clientX);
			if (currentMouseTimeMS === null) return;

			switch (timelineDrag.type) {
				case "divider": {
					const { lineId, segmentIndex, edge, isGapCreation } = timelineDrag;
					const lineBeingDragged = processedLines.find((l) => l.id === lineId);
					if (!lineBeingDragged || dividerStartMouseTimeMs === null) return;

					const deltaTimeMs = Math.round(
						currentMouseTimeMS - dividerStartMouseTimeMs,
					);
					const deltaX = (deltaTimeMs / 1000) * zoom;
					if (isGapCreation && !lockedGapDirection) {
						if (deltaX > 2) lockedGapDirection = "right";
						else if (deltaX < -2) lockedGapDirection = "left";
					}
					if (isGapCreation && !lockedGapDirection) return;
					const handleTime =
						segmentIndex === -1
							? lineBeingDragged.startTime
							: edge === "start"
								? lineBeingDragged.segments[segmentIndex + 1].startTime
								: lineBeingDragged.segments[segmentIndex].endTime;
					let newTime = handleTime + deltaTimeMs;

					if (!shiftKey) {
						let closestSnapTime: number | null = null;
						let minDistancePx = SNAP_THRESHOLD_PX;
						const newTimePx = (newTime / 1000) * zoom;

						for (const targetTime of snapTargetsMs.current) {
							const targetTimePx = (targetTime / 1000) * zoom;
							const distancePx = Math.abs(newTimePx - targetTimePx);
							if (distancePx < minDistancePx) {
								minDistancePx = distancePx;
								closestSnapTime = targetTime;
							}
						}
						if (closestSnapTime !== null) newTime = closestSnapTime;
					}

					const preview = timelineDrag.mergedLineEnd
						? getUpdatedLineForMergedEnd(
								lineBeingDragged,
								newTime,
								isGapCreation,
							)
						: getUpdatedLineForDivider(
								lineBeingDragged,
								segmentIndex,
								newTime,
								isGapCreation,
								zoom,
								lockedGapDirection,
								edge,
							);
					setPreviewLine(preview);
					break;
				}

				case "word-pan": {
					const { lineId, wordId, initialMouseTimeMS, initialWordStartMS } =
						timelineDrag;
					const processedLine = processedLines.find((l) => l.id === lineId);
					if (!processedLine) return;

					const timeDeltaMS = currentMouseTimeMS - initialMouseTimeMS;
					const desiredNewStartMS = initialWordStartMS + timeDeltaMS;

					const preview = getUpdatedLineForWordPan(
						processedLine,
						wordId,
						desiredNewStartMS,
						zoom,
					);
					setPreviewLine(preview);
					break;
				}
				case "line-pan": {
					const { lineId, initialMouseTimeMS, initialLineStartMS } =
						timelineDrag;
					const processedLine = processedLines.find((l) => l.id === lineId);
					if (!processedLine) return;

					const timeDeltaMS = currentMouseTimeMS - initialMouseTimeMS;
					const desiredNewStartMS = initialLineStartMS + timeDeltaMS;

					const preview = getUpdatedLineForLinePan(
						processedLine,
						desiredNewStartMS,
					);
					setPreviewLine(preview);
					break;
				}
			}
		};

		const handleGlobalMouseMove = (event: MouseEvent) => {
			event.preventDefault();
			if (!armed) {
				if (
					dragStartClientX !== null &&
					Math.abs(event.clientX - dragStartClientX) < DRAG_THRESHOLD_PX
				)
					return;
				armed = true;
			}
			lastPointer = { clientX: event.clientX, shiftKey: event.shiftKey };
			updatePreview(event.clientX, event.shiftKey);
		};

		const replayLastPointer = () => {
			if (lastPointer) updatePreview(lastPointer.clientX, lastPointer.shiftKey);
		};
		const unsubscribeScroll = globalStore.sub(
			spectrogramScrollLeftAtom,
			replayLastPointer,
		);
		const unsubscribeZoom = globalStore.sub(
			spectrogramZoomAtom,
			replayLastPointer,
		);

		const handleGlobalMouseUp = (event: MouseEvent) => {
			event.preventDefault();

			const lastSnappedLine = globalStore.get(previewLineAtom);
			if (lastSnappedLine) {
				commitUpdatedLine(lastSnappedLine);
			}

			setTimelineDrag(null);
			setPreviewLine(null);
		};

		let needsBoundarySnapping = false;

		if (timelineDrag.type === "divider") {
			const { segmentIndex } = timelineDrag;
			const lineBeingDragged = processedLines.find(
				(l) => l.id === timelineDrag.lineId,
			);
			if (lineBeingDragged) {
				needsBoundarySnapping =
					segmentIndex === -1 ||
					segmentIndex === lineBeingDragged.segments.length - 1;
			}
		}

		if (needsBoundarySnapping) {
			const lineId = (timelineDrag as TimelineDragOperation).lineId;
			const targets: number[] = [globalStore.get(currentTimeAtom)];
			const otherLineBoundaries = processedLines
				.filter((line) => line.id !== lineId)
				.flatMap((line) => [line.startTime, line.endTime]);
			targets.push(...otherLineBoundaries);
			snapTargetsMs.current = targets.filter(
				(time): time is number => time != null,
			);
		}

		window.addEventListener("mousemove", handleGlobalMouseMove);
		window.addEventListener("mouseup", handleGlobalMouseUp, { once: true });

		return () => {
			window.removeEventListener("mousemove", handleGlobalMouseMove);
			window.removeEventListener("mouseup", handleGlobalMouseUp);
			unsubscribeScroll();
			unsubscribeZoom();
			snapTargetsMs.current = [];
			setPreviewLine(null);
		};
	}, [
		timelineDrag,
		setTimelineDrag,
		setPreviewLine,
		scrollContainerRef,
		processedLines,
	]);

	const bufferPx = 500;
	const viewStartMs = ((scrollLeft - bufferPx) / zoom) * 1000;
	const viewEndMs = ((scrollLeft + clientWidth + bufferPx) / zoom) * 1000;

	const linesToRenderSet = new Set<ProcessedLyricLine>();
	let closestLeft: ProcessedLyricLine | null = null;
	let foundClosestRight = false;

	for (const line of processedLines) {
		if (line.startTime == null || line.endTime == null) continue;

		const inBufferedView =
			line.endTime > viewStartMs && line.startTime < viewEndMs;

		if (inBufferedView) {
			linesToRenderSet.add(line);
			continue;
		}

		if (line.endTime <= viewStartMs) {
			closestLeft = line;
		}

		if (line.startTime >= viewEndMs && !foundClosestRight) {
			linesToRenderSet.add(line);
			foundClosestRight = true;
		}
	}

	if (closestLeft) {
		linesToRenderSet.add(closestLeft);
	}

	const visibleLines = Array.from(linesToRenderSet);

	let linesToRender: ProcessedLyricLine[] = visibleLines;

	if (hiddenLineIds && hiddenLineIds.size > 0) {
		linesToRender = linesToRender.filter((line) => !hiddenLineIds.has(line.id));
	}

	if (!showUnselectedLines) {
		linesToRender = linesToRender.filter((line) => selectedLines.has(line.id));
	}

	// Zoomed out, bars show line numbers that fit without colliding.
	const numbered =
		zoom < WORD_DETAIL_MIN_ZOOM
			? pickNumberedLines(
					linesToRender.flatMap((line) =>
						line.startTime == null || line.endTime == null
							? []
							: [
									{
										id: line.id,
										startTime: line.startTime,
										endTime: line.endTime,
									},
								],
					),
					zoom,
					(id) => lineNumbers.get(id),
				)
			: null;
	const lineNumberOf = (id: string) =>
		numbered?.has(id) ? lineNumbers.get(id) : undefined;

	const ghostLines: ProcessedLyricLine[] = [];
	if (previewActive && previewOffset !== 0) {
		for (const line of processedLines) {
			if (line.startTime == null || line.endTime == null) continue;

			// Calculate visibility based on SHIFTED position
			const shiftedStartMs = line.startTime + previewOffset;
			const shiftedEndMs = line.endTime + previewOffset;

			const inBufferedView =
				shiftedEndMs > viewStartMs && shiftedStartMs < viewEndMs;

			if (!inBufferedView) continue;

			let shouldShowGhost = false;
			if (previewScope === "all") {
				shouldShowGhost = true;
			} else if (previewScope === "selected") {
				shouldShowGhost = selectedLines.has(line.id);
			} else if (previewScope === "selected-following") {
				let firstSelectedIndex = -1;
				processedLines.forEach((l, index) => {
					if (selectedLines.has(l.id)) {
						if (firstSelectedIndex === -1 || index < firstSelectedIndex) {
							firstSelectedIndex = index;
						}
					}
				});
				const currentLineIndex = processedLines.findIndex(
					(l) => l.id === line.id,
				);
				shouldShowGhost =
					firstSelectedIndex !== -1 && currentLineIndex >= firstSelectedIndex;
			} else if (previewScope === "custom") {
				const currentLineIndex = processedLines.findIndex(
					(l) => l.id === line.id,
				);
				shouldShowGhost =
					currentLineIndex >= previewRange[0] - 1 &&
					currentLineIndex < previewRange[1];
			}

			if (shouldShowGhost) ghostLines.push(line);
		}
	}

	return (
		<div className={styles.overlay}>
			{linesToRender.map((line) => {
				const shown = previewLine?.id === line.id ? previewLine : line;
				return (
					<LyricLineSegment
						key={line.id}
						line={line}
						isTouchingStart={isTouchingLaneStart(boundaries, shown)}
						isTouchingEnd={isTouchingLaneEnd(boundaries, shown)}
						lineEndLabels={lineEndLabels}
						lineNumber={lineNumberOf(line.id)}
						{...laneStyleOf(line.id)}
					/>
				);
			})}
			{ghostLines.map((line) => (
				<LyricLineSegment
					key={`ghost-${line.id}`}
					line={line}
					isTouchingStart={isTouchingLaneStart(boundaries, line, previewOffset)}
					isTouchingEnd={isTouchingLaneEnd(boundaries, line, previewOffset)}
					isGhost
					offset={previewOffset}
					{...laneStyleOf(line.id)}
				/>
			))}
		</div>
	);
};

export const LyricTimelineOverlay = memo(LyricTimelineOverlayImpl);
