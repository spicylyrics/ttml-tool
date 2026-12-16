import {
	Checkmark16Regular,
	ChevronDown16Regular,
	Search16Regular,
} from "@fluentui/react-icons";
import { Popover, Text, TextField } from "@radix-ui/themes";
import { Popover as PopoverPrimitive } from "radix-ui";
import {
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from "react";
import { foldSearchText as fold } from "$/utils/text";
import styles from "./index.module.css";

export interface SearchSelectOption {
	value: string;
	label: string;
	/** Heading the option is listed under. Groups keep the order they first appear in. */
	group?: string;
	/** Short text on the right, like the action's current shortcut. */
	hint?: ReactNode;
}

/** A row at the end of the list that runs something instead of picking a value. */
export interface SearchSelectAction {
	id: string;
	label: string;
	icon?: ReactNode;
	onSelect: () => void;
}

type Row<T extends SearchSelectOption> =
	| { kind: "option"; option: T }
	| { kind: "custom"; option: T }
	| { kind: "action"; action: SearchSelectAction };

/** Options whose label or group contains every word of the query. */
export function filterSearchOptions<T extends SearchSelectOption>(
	options: readonly T[],
	query: string,
): T[] {
	const words = fold(query).split(/\s+/).filter(Boolean);
	if (words.length === 0) return [...options];
	return options.filter((option) => {
		const text = fold(`${option.label} ${option.group ?? ""}`);
		return words.every((word) => text.includes(word));
	});
}

const PAGE = 8;

/**
 * A select you type into, for lists too long to scroll through. The field
 * shows the choice; focus it and type to filter the list under it, arrow keys
 * to move, Enter to pick, Esc to close.
 */
export function SearchSelect<T extends SearchSelectOption>({
	value,
	options,
	onValueChange,
	placeholder,
	searchPlaceholder,
	emptyText,
	label,
	valueLabel,
	renderLabel,
	customOption,
	actions,
	onOpenChange,
}: {
	value: string | undefined;
	options: readonly T[];
	onValueChange: (value: string) => void;
	/** Field text while nothing is picked. */
	placeholder: string;
	/** Field text while the list is open and nothing is typed or picked. */
	searchPlaceholder: string;
	emptyText: string;
	/** Accessible name for the field and the list. */
	label: string;
	/** Field text when `value` matches no option, such as a typed-in name. */
	valueLabel?: string;
	/** Draws an option's label, for example in its own font. Defaults to the plain label. */
	renderLabel?: (option: T) => ReactNode;
	/**
	 * Offers what was typed as a value of its own, listed after the matches.
	 * Return undefined when the text can't be used.
	 */
	customOption?: (query: string) => T | undefined;
	/**
	 * Rows that run instead of picking. Always listed, last for the arrow keys,
	 * and pinned under the scrolling matches.
	 */
	actions?: readonly SearchSelectAction[];
	onOpenChange?: (open: boolean) => void;
}) {
	const [open, setOpenState] = useState(false);
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const anchorRef = useRef<HTMLDivElement>(null);
	// The list follows the highlight on open and on key presses only. A pointer
	// moving over a row also highlights it, and scrolling then would pull the
	// list out from under the pointer.
	// "frame" waits a frame, for the list that is still being laid out on open.
	const scrollToActive = useRef<"now" | "frame" | null>(null);
	const listId = useId();
	const optionId = (index: number) => `${listId}-${index}`;

	const setOpen = (next: boolean) => {
		setOpenState(next);
		onOpenChange?.(next);
	};

	const matches = useMemo(
		() => filterSearchOptions(options, query),
		[options, query],
	);
	const rows = useMemo(() => {
		const list: Row<T>[] = matches.map((option) => ({
			kind: "option",
			option,
		}));
		const typed = query.trim();
		const exact = options.some((option) => fold(option.label) === fold(typed));
		const custom = typed && !exact ? customOption?.(typed) : undefined;
		if (custom) list.push({ kind: "custom", option: custom });
		for (const action of actions ?? []) list.push({ kind: "action", action });
		return list;
	}, [matches, options, query, customOption, actions]);
	const active = Math.min(activeIndex, Math.max(rows.length - 1, 0));
	const selected = options.find((option) => option.value === value);

	useEffect(() => {
		const when = scrollToActive.current;
		if (!open || !when) return;
		scrollToActive.current = null;
		const id = optionId(active);
		const scroll = () =>
			document.getElementById(id)?.scrollIntoView({ block: "nearest" });
		// Not cancelled on the next render: opening often re-renders the parent
		// before the frame comes, and the scroll should still happen.
		if (when === "now") scroll();
		else requestAnimationFrame(scroll);
	});

	const moveTo = (index: number, when: "now" | "frame" = "now") => {
		scrollToActive.current = when;
		setActiveIndex(index);
	};

	const show = () => {
		if (open) return;
		setQuery("");
		const current = options.findIndex((option) => option.value === value);
		moveTo(Math.max(current, 0), "frame");
		setOpen(true);
	};

	const choose = (row: Row<T> | undefined) => {
		if (!row) return;
		setOpen(false);
		if (row.kind === "action") row.action.onSelect();
		else onValueChange(row.option.value);
	};

	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.nativeEvent.isComposing) return;
		const last = rows.length - 1;
		switch (event.key) {
			case "ArrowDown":
				event.preventDefault();
				if (!open) return show();
				moveTo(active >= last ? 0 : active + 1);
				break;
			case "ArrowUp":
				event.preventDefault();
				if (!open) return show();
				moveTo(active <= 0 ? last : active - 1);
				break;
			case "PageDown":
				if (!open) return;
				event.preventDefault();
				moveTo(Math.min(active + PAGE, last));
				break;
			case "PageUp":
				if (!open) return;
				event.preventDefault();
				moveTo(Math.max(active - PAGE, 0));
				break;
			case "Enter":
				event.preventDefault();
				if (open) choose(rows[active]);
				else show();
				break;
			case "Escape":
				if (!open) return;
				// Close the list only, not the dialog around it.
				event.preventDefault();
				event.stopPropagation();
				setOpen(false);
				break;
		}
	};

	const fieldText = selected?.label ?? valueLabel ?? "";

	const renderRow = (row: Row<T>, index: number) => {
		const group = row.kind === "option" ? row.option.group : undefined;
		const previous = rows[index - 1];
		const previousGroup =
			previous?.kind === "option" ? previous.option.group : undefined;
		const heading = group !== undefined && group !== previousGroup;
		// A typed-in row sits apart from the matches above it.
		const separated = row.kind === "custom" && previous?.kind === "option";
		const isValue = row.kind === "option" && row.option.value === value;
		const key =
			row.kind === "action"
				? `action:${row.action.id}`
				: `${row.kind}:${row.option.value}`;
		return (
			<div
				key={key}
				className={styles.row}
				data-separated={separated || undefined}
			>
				{heading && (
					<Text
						as="div"
						size="1"
						color="gray"
						className={styles.group}
						aria-hidden
					>
						{group}
					</Text>
				)}
				<div
					id={optionId(index)}
					role="option"
					aria-selected={index === active}
					aria-checked={row.kind === "action" ? undefined : isValue}
					className={styles.option}
					onPointerMove={() => {
						if (index !== active) setActiveIndex(index);
					}}
					onClick={() => choose(row)}
				>
					<span className={styles.check} aria-hidden>
						{row.kind === "action"
							? row.action.icon
							: isValue && <Checkmark16Regular />}
					</span>
					<Text size="2" className={styles.label}>
						{row.kind === "action"
							? row.action.label
							: row.kind === "option" && renderLabel
								? renderLabel(row.option)
								: row.option.label}
					</Text>
					{row.kind !== "action" && row.option.hint && (
						<Text size="1" color="gray" className={styles.hint}>
							{row.option.hint}
						</Text>
					)}
				</div>
			</div>
		);
	};

	return (
		<Popover.Root open={open} onOpenChange={setOpen}>
			{/* The primitive's Anchor: Themes' wrapper drops its children. */}
			<PopoverPrimitive.Anchor asChild>
				<div ref={anchorRef} className={styles.field}>
					<TextField.Root
						size="2"
						value={open ? query : fieldText}
						onChange={(event) => {
							setQuery(event.target.value);
							moveTo(0);
							if (!open) setOpen(true);
						}}
						onFocus={show}
						onClick={show}
						onBlur={() => setOpen(false)}
						onKeyDown={onKeyDown}
						placeholder={open ? fieldText || searchPlaceholder : placeholder}
						role="combobox"
						aria-label={label}
						aria-expanded={open}
						aria-controls={listId}
						aria-autocomplete="list"
						aria-activedescendant={
							open && rows.length > 0 ? optionId(active) : undefined
						}
						autoComplete="off"
						spellCheck={false}
					>
						<TextField.Slot>
							<Search16Regular aria-hidden />
						</TextField.Slot>
						<TextField.Slot>
							{/* Same-named options, like three Auto-scrolls, differ by group. */}
							{!open && selected?.group && (
								<Text size="1" color="gray" className={styles.fieldGroup}>
									{selected.group}
								</Text>
							)}
							<ChevronDown16Regular aria-hidden />
						</TextField.Slot>
					</TextField.Root>
				</div>
			</PopoverPrimitive.Anchor>
			<Popover.Content
				className={styles.content}
				align="start"
				sideOffset={4}
				// Focus stays in the field, which drives the list.
				onOpenAutoFocus={(event) => event.preventDefault()}
				onCloseAutoFocus={(event) => event.preventDefault()}
				onInteractOutside={(event) => {
					if (anchorRef.current?.contains(event.target as Node))
						event.preventDefault();
				}}
				// Keeps the field focused when an option is clicked.
				onMouseDown={(event) => event.preventDefault()}
			>
				{/* Above any action rows, so it reads as the answer to the search. */}
				{matches.length === 0 && !rows.some((row) => row.kind === "custom") && (
					<Text
						as="div"
						size="2"
						color="gray"
						role="status"
						className={styles.empty}
					>
						{emptyText}
					</Text>
				)}
				<div
					id={listId}
					role="listbox"
					aria-label={label}
					className={styles.list}
				>
					<div className={styles.scroll}>
						{rows.map(
							(row, index) => row.kind !== "action" && renderRow(row, index),
						)}
					</div>
					{/* Last for the arrow keys, but pinned so a long list never hides them. */}
					{rows.some((row) => row.kind === "action") && (
						<div className={styles.actions} data-search-actions>
							{rows.map(
								(row, index) => row.kind === "action" && renderRow(row, index),
							)}
						</div>
					)}
				</div>
			</Popover.Content>
		</Popover.Root>
	);
}
