/**
 * Row layout for the spectrogram overlay. Lines that overlap in time split the
 * height between them; everything else keeps all of it, the way a calendar
 * shows meetings that clash.
 *
 * Rows come from the committed times of the lines being shown, never from the
 * view or a drag preview, so nothing changes height while you scroll, zoom or
 * drag. The selection only matters while the unselected lines are hidden: those
 * take no room, so a line shown alone gets the full height. With every line
 * showing, rows also hold still during a sync pass.
 */

export interface LaneLine {
	id: string;
	isBG?: boolean;
	isDuet?: boolean;
	startTime: number;
	endTime: number;
}

/** Row `row` (from the top) of `rows` equal ones. */
export interface LaneSlot {
	row: number;
	rows: number;
}

/** Only lines that have to share the height are listed. */
export type LaneSlots = ReadonlyMap<string, LaneSlot>;

/**
 * Synced lines often clip each other by a few milliseconds. Nobody can see
 * that, and it must not cost a whole row.
 */
const SLIVER_MS = 50;

const overlaps = (a: LaneLine, b: LaneLine) =>
	Math.min(a.endTime, b.endTime) - Math.max(a.startTime, b.startTime) >
	SLIVER_MS;

/** Which role goes higher when lines clash: main, then duet, then background. */
const rankOf = (line: LaneLine) => (line.isBG ? 2 : line.isDuet ? 1 : 0);

/** Places one run of overlapping lines into as few rows as it needs. */
function placeCluster(cluster: LaneLine[], slots: Map<string, LaneSlot>) {
	const rows: LaneLine[][] = [];
	const rowOf = new Map<LaneLine, number>();
	const place = (span: LaneLine, from: number) => {
		let row = from;
		while (rows[row]?.some((other) => overlaps(span, other))) row++;
		if (!rows[row]) rows[row] = [];
		rows[row].push(span);
		rowOf.set(span, row);
	};

	// Highest role first, each under whatever outranks it, so who is on top
	// never depends on who happened to start first.
	for (const line of [...cluster].sort((a, b) => rankOf(a) - rankOf(b))) {
		let below = 0;
		for (const [other, row] of rowOf) {
			if (rankOf(other) < rankOf(line) && overlaps(line, other))
				below = Math.max(below, row + 1);
		}
		place(line, below);
	}

	if (rows.length < 2) return;
	for (const [span, row] of rowOf)
		slots.set(span.id, { row, rows: rows.length });
}

export function layoutLanes(lines: readonly LaneLine[]): LaneSlots {
	const slots = new Map<string, LaneSlot>();
	let cluster: LaneLine[] = [];
	let clusterEnd = 0;
	// Untimed lines draw nothing, so they take no room.
	const timed = lines.filter((line) => line.endTime > line.startTime);
	for (const line of timed.sort((a, b) => a.startTime - b.startTime)) {
		// Touching, or clipping by a sliver, is not overlapping.
		if (cluster.length > 0 && line.startTime + SLIVER_MS >= clusterEnd) {
			placeCluster(cluster, slots);
			cluster = [];
		}
		clusterEnd =
			cluster.length > 0 ? Math.max(clusterEnd, line.endTime) : line.endTime;
		cluster.push(line);
	}
	placeCluster(cluster, slots);
	return slots;
}

/**
 * Returns the layout for each new set of lines. While `hold` is set the last
 * one stays: sync presses move one edge at a time, so a line being re-timed
 * often runs over its neighbor's old times for a moment.
 */
export function createLaneLayout() {
	let last: LaneSlots | undefined;
	return (lines: readonly LaneLine[], hold = false): LaneSlots => {
		if (!hold || !last) last = layoutLanes(lines);
		return last;
	};
}

export interface LaneBoundaries {
	starts: Map<number, string[]>;
	ends: Map<number, string[]>;
	slots: LaneSlots;
}

/** Which lines start and end at each time, for squaring off touching edges. */
export function buildLaneBoundaries(
	lines: readonly LaneLine[],
	slots: LaneSlots,
): LaneBoundaries {
	const starts = new Map<number, string[]>();
	const ends = new Map<number, string[]>();
	const add = (map: Map<number, string[]>, time: number, id: string) => {
		const ids = map.get(time);
		if (ids) ids.push(id);
		else map.set(time, [id]);
	};
	for (const line of lines) {
		if (!(line.endTime > line.startTime)) continue;
		add(starts, line.startTime, line.id);
		add(ends, line.endTime, line.id);
	}
	return { starts, ends, slots };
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
