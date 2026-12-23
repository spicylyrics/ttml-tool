/**
 * Row layout for the spectrogram overlay. Lines that overlap in time split the
 * height between them; everything else keeps all of it, the way a calendar
 * shows meetings that clash.
 *
 * Rows come from the committed line times only, never from the view, the
 * selection or a drag preview, so nothing changes height while you scroll, zoom
 * or drag.
 */

export interface LaneLine {
	id: string;
	isBG?: boolean;
	startTime: number;
	endTime: number;
	/** Keyboard sync is in the middle of this line. */
	syncInProgress?: boolean;
}

/** Row `row` (from the top) of `rows` equal ones. */
export interface LaneSlot {
	row: number;
	rows: number;
}

/** Only lines that have to share the height are listed. */
export type LaneSlots = ReadonlyMap<string, LaneSlot>;

interface Span {
	id: string;
	isBG: boolean;
	start: number;
	end: number;
}

const overlaps = (a: Span, b: Span) => a.start < b.end && b.start < a.end;

/** Places one run of overlapping lines into as few rows as it needs. */
function placeCluster(cluster: Span[], slots: Map<string, LaneSlot>) {
	const rows: Span[][] = [];
	const rowOf = new Map<Span, number>();
	const place = (span: Span, from: number) => {
		let row = from;
		while (rows[row]?.some((other) => overlaps(span, other))) row++;
		if (!rows[row]) rows[row] = [];
		rows[row].push(span);
		rowOf.set(span, row);
	};

	// Main lines first, so a background line that starts early can't end up
	// above the line it sings under.
	const mains = cluster.filter((span) => !span.isBG);
	for (const span of mains) place(span, 0);
	for (const span of cluster) {
		if (!span.isBG) continue;
		let below = 0;
		for (const main of mains) {
			if (overlaps(span, main))
				below = Math.max(below, (rowOf.get(main) ?? 0) + 1);
		}
		place(span, below);
	}

	if (rows.length < 2) return;
	for (const [span, row] of rowOf)
		slots.set(span.id, { row, rows: rows.length });
}

function layoutSpans(spans: Span[]): LaneSlots {
	const slots = new Map<string, LaneSlot>();
	let cluster: Span[] = [];
	let clusterEnd = 0;
	for (const span of spans.sort((a, b) => a.start - b.start)) {
		// Ending where the next one starts is touching, not overlapping.
		if (cluster.length > 0 && span.start >= clusterEnd) {
			placeCluster(cluster, slots);
			cluster = [];
		}
		clusterEnd = cluster.length > 0 ? Math.max(clusterEnd, span.end) : span.end;
		cluster.push(span);
	}
	placeCluster(cluster, slots);
	return slots;
}

/**
 * Returns the layout for each new set of lines. A line being re-synced counts
 * with the times it had before, so key presses don't move the rows around
 * while its old and new times are mixed.
 */
export function createLaneLayout() {
	const settled = new Map<string, Span>();

	return (lines: readonly LaneLine[]): LaneSlots => {
		const spans: Span[] = [];
		for (const line of lines) {
			const before = line.syncInProgress ? settled.get(line.id) : undefined;
			const span = before ?? {
				id: line.id,
				isBG: Boolean(line.isBG),
				start: line.startTime,
				end: line.endTime,
			};
			// Untimed lines draw nothing, so they take no room.
			if (!(span.end > span.start)) continue;
			if (!line.syncInProgress) settled.set(line.id, span);
			spans.push(span);
		}
		return layoutSpans(spans);
	};
}

export interface LaneBoundaries {
	starts: Map<number, string[]>;
	ends: Map<number, string[]>;
	byId: Map<string, LaneLine>;
	slots: LaneSlots;
}

/** Which lines start and end at each time, for squaring off touching edges. */
export function buildLaneBoundaries(
	lines: readonly LaneLine[],
	slots: LaneSlots,
): LaneBoundaries {
	const starts = new Map<number, string[]>();
	const ends = new Map<number, string[]>();
	const byId = new Map<string, LaneLine>();
	const add = (map: Map<number, string[]>, time: number, id: string) => {
		const ids = map.get(time);
		if (ids) ids.push(id);
		else map.set(time, [id]);
	};
	for (const line of lines) {
		byId.set(line.id, line);
		if (!(line.endTime > line.startTime)) continue;
		add(starts, line.startTime, line.id);
		add(ends, line.endTime, line.id);
	}
	return { starts, ends, byId, slots };
}

const FULL: LaneSlot = { row: 0, rows: 1 };

/** Whether any other line in `ids` covers some of the same height as `id`. */
function meets(slots: LaneSlots, id: string, ids: string[] | undefined) {
	const a = slots.get(id) ?? FULL;
	return !!ids?.some((other) => {
		if (other === id) return false;
		const b = slots.get(other) ?? FULL;
		return (
			a.row * b.rows < (b.row + 1) * a.rows &&
			b.row * a.rows < (a.row + 1) * b.rows
		);
	});
}

/** Whether another line ends where this one starts, next to it on screen. */
export function isTouchingLaneStart(
	{ ends, slots }: LaneBoundaries,
	line: LaneLine,
	offset = 0,
): boolean {
	return meets(slots, line.id, ends.get(Math.max(0, line.startTime + offset)));
}

/** Whether another line starts where this one ends, next to it on screen. */
export function isTouchingLaneEnd(
	{ starts, slots }: LaneBoundaries,
	line: LaneLine,
	offset = 0,
): boolean {
	return meets(slots, line.id, starts.get(Math.max(0, line.endTime + offset)));
}
