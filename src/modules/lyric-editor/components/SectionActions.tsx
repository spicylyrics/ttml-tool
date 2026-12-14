import { ContextMenu } from "@radix-ui/themes";
import { useAtomValue, useSetAtom } from "jotai";
import { useSetImmerAtom } from "jotai-immer";
import { useTranslation } from "react-i18next";
import { lyricLinesAtom } from "$/states/main";
import { editingSectionIdAtom } from "../states/sections";
import { startSectionAt } from "../utils/section-editing";
import { getSectionBoundsById } from "../utils/section-system";

/**
 * For `onCloseAutoFocus` on a menu that can open the section name box. A menu
 * hands focus back as it closes, which would leave the box open but not typed
 * into, with keys still going to the editor.
 */
export function focusSectionNameOnClose(event: Event) {
	const input = document.querySelector<HTMLInputElement>(
		"input[data-section-name]",
	);
	if (!input) return;
	event.preventDefault();
	input.focus();
}

/**
 * Starts a section at this line, then opens its label for renaming. Inside a
 * section it splits it there and keeps its type; on unassigned lines it makes
 * a verse. In both Edit and Time mode, so a missed section doesn't mean
 * switching back and forth.
 */
export function StartSectionHereItem({ lineIndex }: { lineIndex: number }) {
	const { t } = useTranslation();
	const lyrics = useAtomValue(lyricLinesAtom);
	const editLyrics = useSetImmerAtom(lyricLinesAtom);
	const setEditingSectionId = useSetAtom(editingSectionIdAtom);
	const line = lyrics.lyricLines[lineIndex];
	const section = lyrics.sections?.find((item) => item.id === line?.sectionId);
	const startsSection =
		!!section &&
		getSectionBoundsById(lyrics.lyricLines, section.id)?.start === lineIndex;
	return (
		<ContextMenu.Item
			disabled={!line || startsSection}
			onSelect={() => {
				let createdId: string | undefined;
				editLyrics((draft) => {
					createdId = startSectionAt(
						draft,
						lineIndex,
						section?.category ?? "verse",
					)?.id;
				});
				if (createdId) setEditingSectionId(createdId);
			}}
		>
			{t("sectionEditing.startHere", "Start section here")}
		</ContextMenu.Item>
	);
}
