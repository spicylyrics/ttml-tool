import { ContextMenu } from "@radix-ui/themes";
import {
	type Atom,
	atom,
	type createStore,
	useAtomValue,
	useStore,
} from "jotai";
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
	combineWordsApplyToAllAtom,
	combineWordsIgnoreCaseAtom,
} from "$/modules/lyric-editor/tools/combine-words-options";
import { applyCombine } from "$/modules/lyric-editor/utils/apply-combine";
import { MENU_ACTIONS, type MenuAction } from "$/modules/menu-actions/actions";
import { combineWordsDialogAtom } from "$/states/dialogs";
import {
	lyricLinesAtom,
	selectedLinesAtom,
	selectedWordsAtom,
} from "$/states/main";
import { formatKeyBindings } from "$/utils/keybindings";
import {
	hasSelectedWordAtom,
	openReplaceSelectedWord,
	openSplitSelectedWord,
	selectedWordTargetAtom,
} from "./word-actions";

type Store = ReturnType<typeof createStore>;

interface WordItem {
	/** Its palette action, for the label and the bound shortcut. */
	action: MenuAction;
	enabledAtom: Atom<boolean>;
	run: (store: Store) => void;
}

const WORD_ITEMS: WordItem[] = [
	{
		action: MENU_ACTIONS.splitSelectedWord,
		enabledAtom: hasSelectedWordAtom,
		run: openSplitSelectedWord,
	},
	{
		action: MENU_ACTIONS.replaceSelectedWord,
		enabledAtom: hasSelectedWordAtom,
		run: openReplaceSelectedWord,
	},
];

function WordMenuItem({ item, onLine }: { item: WordItem; onLine: boolean }) {
	const { t } = useTranslation();
	const store = useStore();
	const keys = useAtomValue(item.action.command.atom);
	const enabled = useAtomValue(item.enabledAtom);
	return (
		<ContextMenu.Item
			disabled={!(onLine && enabled)}
			onSelect={() => item.run(store)}
			shortcut={keys.length > 0 ? formatKeyBindings(keys) : undefined}
		>
			{item.action.label((key, fallback) => t(key, fallback))}
		</ContextMenu.Item>
	);
}

/**
 * Combine words for words Shift+clicked on the right-clicked line. Opens the
 * same dialog as Edit mode; Shift+click on the item combines straight away.
 */
function CombineMenuItem({ lineIndex }: { lineIndex: number }) {
	const { t } = useTranslation();
	const store = useStore();
	const action = MENU_ACTIONS.combineWords;
	const keys = useAtomValue(action.command.atom);
	const enabled = useAtomValue(
		useMemo(
			() =>
				atom((get) => {
					const words = get(selectedWordsAtom);
					const [lineId] = get(selectedLinesAtom);
					return (
						words.size > 1 &&
						get(lyricLinesAtom).lyricLines[lineIndex]?.id === lineId
					);
				}),
			[lineIndex],
		),
	);
	const shiftRef = useRef(false);
	return (
		<ContextMenu.Item
			disabled={!enabled}
			onPointerDown={(event) => {
				shiftRef.current = event.shiftKey;
			}}
			onSelect={() => {
				const immediate = shiftRef.current;
				shiftRef.current = false;
				if (immediate) {
					applyCombine(store, lineIndex, {
						applyToAll: store.get(combineWordsApplyToAllAtom),
						ignoreCase: store.get(combineWordsIgnoreCaseAtom),
					});
				} else {
					store.set(combineWordsDialogAtom, { open: true, lineIndex });
				}
			}}
			shortcut={keys.length > 0 ? formatKeyBindings(keys) : undefined}
		>
			{action.label((key, fallback) => t(key, fallback))}
		</ContextMenu.Item>
	);
}

/**
 * Split and replace for the word selected in Time mode, and Combine words
 * for a Shift+click selection, in the line context menu. Greyed out unless
 * the selection is on the right-clicked line.
 */
export function TimeModeWordMenuItems({ lineIndex }: { lineIndex: number }) {
	const target = useAtomValue(selectedWordTargetAtom);
	const onLine = target?.lineIndex === lineIndex;
	return (
		<>
			{WORD_ITEMS.map((item) => (
				<WordMenuItem
					key={item.action.command.id}
					item={item}
					onLine={onLine}
				/>
			))}
			<CombineMenuItem lineIndex={lineIndex} />
			<ContextMenu.Separator />
		</>
	);
}
