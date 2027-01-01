import { lazy, Suspense } from "react";
import { ReportDialog } from "$/components/ReportProblem";
import { LatencyTestDialog } from "$/modules/audio/modals/LatencyTest.tsx";
import { CommandPalette } from "$/modules/command-palette/CommandPalette.tsx";
import { EditAsTextDialog } from "$/modules/edit-as-text/modals/EditAsTextDialog.tsx";
import { UrbanDictionaryDialog } from "$/modules/lyric-editor/modals/UrbanDictionaryDialog.tsx";
import { CombineWordsDialog } from "$/modules/lyric-editor/tools/CombineWordsDialog.tsx";
import { ReplaceRomanizationDialog } from "$/modules/lyric-editor/tools/ReplaceRomanizationDialog.tsx";
import { ReplaceWordCombinationDialog } from "$/modules/lyric-editor/tools/ReplaceWordCombinationDialog.tsx";
import { ReplaceWordDialog } from "$/modules/lyric-editor/tools/ReplaceWordDialog.tsx";
import { TimeShiftDialog } from "$/modules/lyric-editor/tools/TimeShift.tsx";
import { TimeStretchDialog } from "$/modules/lyric-editor/tools/TimeStretch.tsx";
import { ImportLyricsDialog } from "$/modules/lyrics-import/modals/ImportLyricsDialog.tsx";
import { CopyAsTextDialog } from "$/modules/project/modals/CopyAsTextDialog.tsx";
import { HistoryRestoreDialog } from "$/modules/project/modals/HistoryRestore.tsx";
import { MetadataEditor } from "$/modules/project/modals/MetadataEditor.tsx";
import { RomanizationPanel } from "$/modules/romanization/RomanizationPanel.tsx";
import { AdvancedSegmentationDialog } from "$/modules/segmentation/components/AdvancedSegmentation.tsx";

const ProjectsDialog = lazy(() =>
	import("$/modules/project/modals/ProjectsDialog").then((m) => ({
		default: m.ProjectsDialog,
	})),
);

import { AutoSegmentDialog } from "$/modules/segmentation/components/AutoSegmentDialog.tsx";
import { LearnedSplitsDialog } from "$/modules/segmentation/components/LearnedSplits.tsx";
import { SuggestedSplitsDialog } from "$/modules/segmentation/components/SuggestedSplits.tsx";
import { SplitWordDialog } from "$/modules/segmentation/components/split-word.tsx";
import { SettingsDialog } from "$/modules/settings/modals/index.tsx";
import { SongwriterFinderDialog } from "$/modules/songwriters/modals/SongwriterFinderDialog.tsx";
import { TTMLChecklistDialog } from "$/modules/ttml-checklist/TTMLChecklistDialog.tsx";
import { BackgroundVocalsDialog } from "./background-vocals.tsx";
import { ConfirmationDialog } from "./confirmation.tsx";
import { CreateProjectPromptDialog } from "./create-project-prompt.tsx";
import { WhichIsVocalsDialog } from "./which-is-vocals.tsx";

export const Dialogs = () => {
	return (
		<>
			<ImportLyricsDialog />
			<MetadataEditor />
			<SettingsDialog />
			<SplitWordDialog />
			<CombineWordsDialog />
			<ReplaceWordDialog />
			<ReplaceWordCombinationDialog />
			<ReplaceRomanizationDialog />
			<RomanizationPanel />
			<LatencyTestDialog />
			<TTMLChecklistDialog />
			<ConfirmationDialog />
			<CreateProjectPromptDialog />
			<WhichIsVocalsDialog />
			<BackgroundVocalsDialog />
			<HistoryRestoreDialog />
			<Suspense fallback={null}>
				<ProjectsDialog />
			</Suspense>
			<AdvancedSegmentationDialog />
			<AutoSegmentDialog />
			<LearnedSplitsDialog />
			<TimeShiftDialog />
			<TimeStretchDialog />

			<SongwriterFinderDialog />
			<UrbanDictionaryDialog />
			<SuggestedSplitsDialog />
			<CommandPalette />
			<EditAsTextDialog />
			<CopyAsTextDialog />
			<ReportDialog />
		</>
	);
};

export default Dialogs;
