/*
 * Copyright 2023-2026 Steve Xiao (stevexmh@qq.com) and contributors.
 *
 * 本源代码文件是属于 AMLL TTML Tool 项目的一部分。
 * This source code file is a part of AMLL TTML Tool project.
 * 本项目的源代码的使用受到 GNU GENERAL PUBLIC LICENSE version 3 许可证的约束，具体可以参阅以下链接。
 * Use of this source code is governed by the GNU GPLv3 license that can be found through the following link.
 *
 * https://github.com/spicylyrics/ttml-tool/blob/main/LICENSE
 */

import type { KeyboardEvent, MouseEvent, PointerEvent, RefObject } from "react";
import { extendWordSelection } from "$/modules/time-mode-editing/word-selection";
import type { LyricLine, LyricWord } from "$/types/ttml.ts";
import { releaseTextField } from "$/utils/release-pointer-focus.ts";
import { msToTimestamp } from "$/utils/timestamp.ts";
import type { useSyncWordEditing } from "./use-sync-word-editing";

export const useSyncWordEvents = ({
	line,
	syncId,
	wordIndex,
	lineIndex,
	word,
	editableField,
	enableTimeModeDoubleClickEdit,
	enableManualTimestampEdit,
	startTime,
	endTime,
	lastClickTimeRef,
	setSelectedLines,
	setSelectedWords,
	setEditingWordState,
	setOpenSplitWordDialog,
	editing,
}: {
	line: LyricLine;
	syncId: string;
	wordIndex: number;
	lineIndex: number;
	word: LyricWord;
	editableField: "word" | "romanWord";
	enableTimeModeDoubleClickEdit: boolean;
	enableManualTimestampEdit: boolean;
	startTime: number;
	endTime: number;
	lastClickTimeRef: RefObject<number>;
	setSelectedLines: (recipe: (state: Set<string>) => void) => void;
	setSelectedWords: (recipe: (state: Set<string>) => void) => void;
	setEditingWordState: (state: {
		wordIndex: number;
		lineIndex: number;
		word: string;
	}) => void;
	setOpenSplitWordDialog: (open: boolean) => void;
	editing: ReturnType<typeof useSyncWordEditing>;
}) => {
	const {
		editingInput,
		setEditingTime,
		setEditingInput,
		setEditingTextField,
		setEditingTextValue,
		editingTextValueRef,
		commitTimeEdit,
		cancelTimeEdit,
		commitTextEdit,
		cancelTextEdit,
	} = editing;
	const onWordPointerDown = (evt: PointerEvent<HTMLDivElement>) => {
		evt.stopPropagation();
		evt.preventDefault();
		const shift = evt.shiftKey;
		// A right-click on a selected word opens the menu for the whole
		// selection, so Combine words can act on it.
		const keepSelection = evt.button === 2;
		setSelectedWords((state) => {
			if (keepSelection && state.has(syncId)) return;
			const range = shift ? extendWordSelection(line, state, syncId) : null;
			state.clear();
			for (const id of range ?? [syncId]) state.add(id);
		});
		setSelectedLines((state) => {
			state.clear();
			state.add(line.id);
		});
	};
	const onWordClick = (evt: MouseEvent<HTMLDivElement>) => {
		evt.stopPropagation();
		evt.preventDefault();
		// Not on pointer down: saving a timestamp can resize its word, and the
		// click would then land beside the word that was pressed.
		releaseTextField(evt.target);

		const now = Date.now();
		const clickInterval = now - lastClickTimeRef.current;
		lastClickTimeRef.current = now;

		// Only trigger double-click actions within the standard double-click window.
		if (clickInterval > 300) return;

		if (evt.ctrlKey || evt.metaKey) {
			setEditingWordState({
				wordIndex,
				lineIndex,
				word: word.word,
			});
			setOpenSplitWordDialog(true);
			return;
		}
		if (!enableTimeModeDoubleClickEdit) return;

		const value = word[editableField] || "";
		editingTextValueRef.current = value;
		setEditingTextValue(value);
		setEditingTextField(editableField);
	};
	const onStartTimeClick = (e: MouseEvent<HTMLDivElement>) => {
		if (!enableManualTimestampEdit) return;
		e.stopPropagation();
		setEditingInput(msToTimestamp(startTime));
		setEditingTime("start");
	};
	const onStartTimeKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		e.stopPropagation();
		if (e.nativeEvent.isComposing) return;
		if (e.key === "Enter") commitTimeEdit("start", editingInput);
		if (e.key === "Escape") cancelTimeEdit();
	};
	const onTextKeyDown = (
		event: KeyboardEvent<HTMLInputElement>,
		editingTextField: "word" | "romanWord",
	) => {
		event.stopPropagation();
		if (event.nativeEvent.isComposing) return;
		if (event.key === "Enter") {
			event.preventDefault();
			commitTextEdit(editingTextField, event.currentTarget.value);
		}
		if (event.key === "Escape") {
			event.preventDefault();
			cancelTextEdit();
		}
	};
	const onEndTimeClick = (e: MouseEvent<HTMLDivElement>) => {
		if (!enableManualTimestampEdit) return;
		e.stopPropagation();
		setEditingInput(msToTimestamp(endTime));
		setEditingTime("end");
	};
	const onEndTimeKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		e.stopPropagation();
		if (e.nativeEvent.isComposing) return;
		if (e.key === "Enter") commitTimeEdit("end", editingInput);
		if (e.key === "Escape") cancelTimeEdit();
	};
	return {
		onWordPointerDown,
		onWordClick,
		onStartTimeClick,
		onStartTimeKeyDown,
		onTextKeyDown,
		onEndTimeClick,
		onEndTimeKeyDown,
	};
};
