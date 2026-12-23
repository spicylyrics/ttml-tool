import { migrateKeyBindingDefaults } from "./default-migrations";
import { t } from "./i18n-helper";
import { registerCommand } from "./registry";
import type { I18nKey, KeyBindingMode, KeyBindingsConfig } from "./types";

// Before any shortcut is read, so regulars keep defaults that changed.
try {
	if (typeof localStorage !== "undefined")
		migrateKeyBindingDefaults(localStorage);
} catch {
	// Storage can be blocked; the shipped defaults still apply.
}

const IS_MAC = navigator.userAgent.includes("Mac");
const CONTROL_KEY = IS_MAC ? "Meta" : "Control";
const DELETE_KEY = IS_MAC ? "Backspace" : "Delete";

// =========================================================================================
//  文件操作
// =========================================================================================

export const cmdNewFile = registerCommand(
	"newFile",
	[CONTROL_KEY, "KeyN"],
	t("settingsDialog.keybindings.newFile"),
	"File",
);

export const cmdOpenFile = registerCommand(
	"openFile",
	[CONTROL_KEY, "KeyO"],
	t("settingsDialog.keybindings.openFile"),
	"File",
);

export const cmdSaveFile = registerCommand(
	"saveFile",
	[CONTROL_KEY, "KeyS"],
	t("settingsDialog.keybindings.saveFile"),
	"File",
);

// =========================================================================================
//  编辑与选择
// =========================================================================================

export const cmdUndo = registerCommand(
	"undo",
	[CONTROL_KEY, "KeyZ"],
	t("settingsDialog.keybindings.undo"),
	"Edit",
);

export const cmdRedo = registerCommand(
	"redo",
	[CONTROL_KEY, "Shift", "KeyZ"],
	t("settingsDialog.keybindings.redo"),
	"Edit",
);

export const cmdRedoAlternate = registerCommand(
	"redoAlternate",
	[CONTROL_KEY, "KeyY"],
	t("settingsDialog.keybindings.redoAlternate"),
	"Edit",
);

export const cmdSelectAll = registerCommand(
	"selectAll",
	[CONTROL_KEY, "KeyA"],
	t("settingsDialog.keybindings.selectAll"),
	"Edit",
);

export const cmdUnselectAll = registerCommand(
	"unselectAll",
	[CONTROL_KEY, "Escape"],
	t("settingsDialog.keybindings.unselectAll"),
	"Edit",
);

// Edit as text mounts their handlers and opens with its search ready.
export const cmdFindInLyrics = registerCommand(
	"findInLyrics",
	[CONTROL_KEY, "KeyF"],
	t("settingsDialog.keybindings.findInLyrics"),
	"Edit",
);

// Cmd+H hides the app on macOS.
export const cmdReplaceInLyrics = registerCommand(
	"replaceInLyrics",
	IS_MAC ? [CONTROL_KEY, "Alt", "KeyF"] : [CONTROL_KEY, "KeyH"],
	t("settingsDialog.keybindings.replaceInLyrics"),
	"Edit",
);

export const cmdDeleteSelection = registerCommand(
	"deleteSelection",
	[DELETE_KEY],
	t("settingsDialog.keybindings.deleteSelection"),
	"Edit",
);

export const cmdAutoSegment = registerCommand(
	"autoSegment",
	["KeyE"],
	t("settingsDialog.keybindings.autoSegment"),
	"Edit",
	// Sync mode uses E for "next word and play".
	["edit"],
);

export const cmdAutoSegmentDialog = registerCommand(
	"autoSegmentDialog",
	["Shift", "KeyE"],
	t("settingsDialog.keybindings.autoSegmentDialog"),
	"Edit",
);

// =========================================================================================
//  视图模式
// =========================================================================================

export const cmdSwitchEditMode = registerCommand(
	"switchEditMode",
	["Shift", "Digit1"],
	t("settingsDialog.keybindings.switchEditMode"),
	"View",
	["edit", "sync", "preview", "transcribe"],
);

export const cmdSwitchSyncMode = registerCommand(
	"switchSyncMode",
	["Shift", "Digit2"],
	t("settingsDialog.keybindings.switchSyncMode"),
	"View",
	["edit", "sync", "preview", "transcribe"],
);

export const cmdSwitchPreviewMode = registerCommand(
	"switchPreviewMode",
	["Shift", "Digit3"],
	t("settingsDialog.keybindings.switchPreviewMode"),
	"View",
	["edit", "sync", "preview", "transcribe"],
);

export const cmdLocateActiveLine = registerCommand(
	"locateActiveLine",
	[CONTROL_KEY, "Shift", "KeyL"],
	t("settingsDialog.keybindings.locateActiveLine"),
	"View",
);

export const cmdInterfaceScaleUp = registerCommand(
	"interfaceScaleUp",
	[CONTROL_KEY, "Equal"],
	t("settingsDialog.keybindings.interfaceScaleUp"),
	"View",
);

export const cmdInterfaceScaleUpAlternate = registerCommand(
	"interfaceScaleUpAlternate",
	[CONTROL_KEY, "Shift", "Equal"],
	t("settingsDialog.keybindings.interfaceScaleUpAlternate"),
	"View",
);

export const cmdInterfaceScaleDown = registerCommand(
	"interfaceScaleDown",
	[CONTROL_KEY, "Minus"],
	t("settingsDialog.keybindings.interfaceScaleDown"),
	"View",
);

export const cmdInterfaceScaleReset = registerCommand(
	"interfaceScaleReset",
	[CONTROL_KEY, "Digit0"],
	t("settingsDialog.keybindings.interfaceScaleReset"),
	"View",
);

// The command palette mounts their handlers.
export const cmdOpenCommandPalette = registerCommand(
	"openCommandPalette",
	[CONTROL_KEY, "KeyK"],
	t("commandPalette.shortcut"),
	"View",
	["edit", "sync", "preview", "transcribe"],
);

export const cmdOpenCommandPaletteAlternate = registerCommand(
	"openCommandPaletteAlternate",
	[CONTROL_KEY, "Shift", "KeyP"],
	t("commandPalette.shortcutAlternate"),
	"View",
	["edit", "sync", "preview", "transcribe"],
);

// =========================================================================================
//  打轴操作
// =========================================================================================

export const cmdMoveNextWord = registerCommand(
	"moveNextWord",
	["KeyD"],
	t("settingsDialog.keybindings.moveNextWord"),
	"Sync",
);

export const cmdMovePrevWord = registerCommand(
	"movePrevWord",
	["KeyA"],
	t("settingsDialog.keybindings.movePrevWord"),
	"Sync",
);

export const cmdMoveNextLine = registerCommand(
	"moveNextLine",
	["KeyS"],
	t("settingsDialog.keybindings.moveNextLine"),
	"Sync",
);

export const cmdMovePrevLine = registerCommand(
	"movePrevLine",
	["KeyW"],
	t("settingsDialog.keybindings.movePrevLine"),
	"Sync",
);

export const cmdMovePrevWordAndPlay = registerCommand(
	"movePrevWordAndPlay",
	["KeyQ"],
	t("settingsDialog.keybindings.movePrevWordAndPlay"),
	"Sync",
);

export const cmdMoveNextWordAndPlay = registerCommand(
	"moveNextWordAndPlay",
	["KeyE"],
	t("settingsDialog.keybindings.moveNextWordAndPlay"),
	"Sync",
);

export const cmdSyncStart = registerCommand(
	"syncStart",
	["KeyF"],
	t("settingsDialog.keybindings.syncStart"),
	"Sync",
);

export const cmdSyncNext = registerCommand(
	"syncNext",
	["KeyG"],
	t("settingsDialog.keybindings.syncNext"),
	"Sync",
);

export const cmdSyncEnd = registerCommand(
	"syncEnd",
	["KeyH"],
	t("settingsDialog.keybindings.syncEnd"),
	"Sync",
);

export const cmdToggleWordHighlight = registerCommand(
	"toggleWordHighlight",
	["KeyK"],
	t("settingsDialog.keybindings.toggleWordHighlight"),
	"Sync",
);

export const cmdUrbanDictionary = registerCommand(
	"urbanDictionary",
	["Shift", "KeyF"],
	t("settingsDialog.keybindings.urbanDictionary"),
	"Edit",
	["edit"],
);

export const cmdUrbanDictionarySync = registerCommand(
	"urbanDictionarySync",
	["Shift", "KeyF"],
	t("settingsDialog.keybindings.urbanDictionarySync"),
	"Sync",
);

export const cmdMoveFirstWordAndPlay = registerCommand(
	"moveFirstWordAndPlay",
	["Home"],
	t("settingsDialog.keybindings.moveFirstWordAndPlay"),
	"Sync",
);

export const cmdMoveLastWordAndPlay = registerCommand(
	"moveLastWordAndPlay",
	["End"],
	t("settingsDialog.keybindings.moveLastWordAndPlay"),
	"Sync",
);

// Shift moves 10 times as far and Alt by 1 ms; Edit mode moves whole lines.
export const cmdNudgeEarlier = registerCommand(
	"nudgeEarlier",
	["Comma"],
	t("settingsDialog.keybindings.nudgeEarlier"),
	"Sync",
	["edit", "sync"],
);

export const cmdNudgeLater = registerCommand(
	"nudgeLater",
	["Period"],
	t("settingsDialog.keybindings.nudgeLater"),
	"Sync",
	["edit", "sync"],
);

// The word's end, in Time mode; a pair of its own, away from the start keys.
export const cmdNudgeEndEarlier = registerCommand(
	"nudgeEndEarlier",
	["Minus"],
	t("settingsDialog.keybindings.nudgeEndEarlier"),
	"Sync",
);

export const cmdNudgeEndLater = registerCommand(
	"nudgeEndLater",
	["Equal"],
	t("settingsDialog.keybindings.nudgeEndLater"),
	"Sync",
);

// =========================================================================================
//  音频控制
// =========================================================================================

export const cmdPlayPause = registerCommand(
	"playPause",
	["Space"],
	t("settingsDialog.keybindings.playPause"),
	"Audio",
);

export const cmdSeekForward = registerCommand(
	"seekForward",
	["ArrowRight"],
	t("settingsDialog.keybindings.seekForward"),
	"Audio",
);

export const cmdSeekBackward = registerCommand(
	"seekBackward",
	["ArrowLeft"],
	t("settingsDialog.keybindings.seekBackward"),
	"Audio",
);

export const cmdVolumeUp = registerCommand(
	"volumeUp",
	["ArrowUp"],
	t("settingsDialog.keybindings.volumeUp"),
	"Audio",
);

export const cmdVolumeDown = registerCommand(
	"volumeDown",
	["ArrowDown"],
	t("settingsDialog.keybindings.volumeDown"),
	"Audio",
);

export const cmdPlaybackRateUp = registerCommand(
	"playbackRateUp",
	["BracketRight"],
	t("settingsDialog.keybindings.playbackRateUp"),
	"Audio",
);

export const cmdPlaybackRateDown = registerCommand(
	"playbackRateDown",
	["BracketLeft"],
	t("settingsDialog.keybindings.playbackRateDown"),
	"Audio",
);

export const cmdPlaybackRateReset = registerCommand(
	"playbackRateReset",
	["Quote"],
	t("settingsDialog.keybindings.playbackRateReset"),
	"Audio",
);

// Flips to the vocals and back, without leaving the keys.
export const cmdToggleVocals = registerCommand(
	"toggleVocals",
	["KeyV"],
	t("settingsDialog.keybindings.toggleVocals"),
	"Audio",
);

export const cmdDuplicatePaste = registerCommand(
	"duplicatePaste",
	[CONTROL_KEY, "KeyL"],
	t("settingsDialog.keybindings.duplicatePaste"),
	"Edit",
);

// =========================================================================================
//  试听 (Audio) / 频谱图
// =========================================================================================

// Play selection works on words picked in the editor or the spectrogram.
export const cmdAuditionSelectionBefore = registerCommand(
	"auditionSelectionBefore",
	["KeyZ"],
	t("settingsDialog.keybindings.auditionSelectionBefore"),
	"Audio",
);

export const cmdAuditionSelection = registerCommand(
	"auditionSelection",
	["KeyX"],
	t("settingsDialog.keybindings.auditionSelection"),
	"Audio",
);

export const cmdAuditionSelectionAfter = registerCommand(
	"auditionSelectionAfter",
	["KeyC"],
	t("settingsDialog.keybindings.auditionSelectionAfter"),
	"Audio",
);

export const cmdCancelTimelineEditing = registerCommand(
	"cancelTimelineEditing",
	["Escape"],
	t("settingsDialog.keybindings.cancelTimelineEditing"),
	"Spectrogram",
);

export const cmdToggleSpectrogramFollow = registerCommand(
	"toggleSpectrogramFollow",
	["Shift", "KeyP"],
	t("spectrogramFollow.shortcut"),
	"Spectrogram",
);

// =========================================================================================
//  Transcribe
// =========================================================================================

/** Listed only while the Transcribe tab is switched on. */
function transcribeCommand(
	id: string,
	defaultKeys: KeyBindingsConfig,
	description: I18nKey,
	// The text box's own keys, so they can't clash with the other modes.
	modes: readonly KeyBindingMode[] = ["transcribe"],
) {
	return registerCommand(id, defaultKeys, description, "Transcribe", modes);
}

export const cmdSwitchTranscribeMode = transcribeCommand(
	"switchTranscribeMode",
	["Shift", "Digit4"],
	t("settingsDialog.keybindings.switchTranscribeMode"),
	["edit", "sync", "preview", "transcribe"],
);

// The text box handles these itself, and the global listener stays quiet while
// typing. Esc types nothing, so one hand can pause without leaving the text; an
// open find panel keeps it, and it never counts while an IME is composing.
export const cmdTranscribePlayPause = transcribeCommand(
	"transcribePlayPause",
	["Escape"],
	t("settingsDialog.keybindings.transcribePlayPause"),
);

export const cmdTranscribeSeekBackward = transcribeCommand(
	"transcribeSeekBackward",
	["Alt", "ArrowLeft"],
	t("settingsDialog.keybindings.transcribeSeekBackward"),
);

export const cmdTranscribeSeekForward = transcribeCommand(
	"transcribeSeekForward",
	["Alt", "ArrowRight"],
	t("settingsDialog.keybindings.transcribeSeekForward"),
);

export const cmdTranscribeSlower = transcribeCommand(
	"transcribeSlower",
	["Alt", "BracketLeft"],
	t("settingsDialog.keybindings.transcribeSlower"),
);

export const cmdTranscribeFaster = transcribeCommand(
	"transcribeFaster",
	["Alt", "BracketRight"],
	t("settingsDialog.keybindings.transcribeFaster"),
);

export const cmdTranscribeResetSpeed = transcribeCommand(
	"transcribeResetSpeed",
	["Alt", "Quote"],
	t("settingsDialog.keybindings.transcribeResetSpeed"),
);

export const cmdTranscribeVolumeDown = transcribeCommand(
	"transcribeVolumeDown",
	["Alt", "ArrowDown"],
	t("settingsDialog.keybindings.transcribeVolumeDown"),
);

export const cmdTranscribeVolumeUp = transcribeCommand(
	"transcribeVolumeUp",
	["Alt", "ArrowUp"],
	t("settingsDialog.keybindings.transcribeVolumeUp"),
);

export const cmdTranscribeToggleVocals = transcribeCommand(
	"transcribeToggleVocals",
	["Alt", "KeyV"],
	t("settingsDialog.keybindings.transcribeToggleVocals"),
);

export const cmdTranscribeBold = transcribeCommand(
	"transcribeBold",
	["Control", "KeyB"],
	t("settingsDialog.keybindings.transcribeBold"),
);

export const cmdTranscribeItalic = transcribeCommand(
	"transcribeItalic",
	["Control", "KeyG"],
	t("settingsDialog.keybindings.transcribeItalic"),
);

/** Give the line to the first four singers of the song's list. */
export const cmdTranscribeSingers = [
	transcribeCommand(
		"transcribeSinger1",
		["Alt", "Digit1"],
		t("settingsDialog.keybindings.transcribeSinger1"),
	),
	transcribeCommand(
		"transcribeSinger2",
		["Alt", "Digit2"],
		t("settingsDialog.keybindings.transcribeSinger2"),
	),
	transcribeCommand(
		"transcribeSinger3",
		["Alt", "Digit3"],
		t("settingsDialog.keybindings.transcribeSinger3"),
	),
	transcribeCommand(
		"transcribeSinger4",
		["Alt", "Digit4"],
		t("settingsDialog.keybindings.transcribeSinger4"),
	),
];

/**
 * Adds one of the first four singers to whoever sings the lines already, so
 * the lines are sung together.
 */
export const cmdTranscribeAlsoSingers = [
	transcribeCommand(
		"transcribeAlsoSinger1",
		["Alt", "Shift", "Digit1"],
		t("settingsDialog.keybindings.transcribeAlsoSinger1"),
	),
	transcribeCommand(
		"transcribeAlsoSinger2",
		["Alt", "Shift", "Digit2"],
		t("settingsDialog.keybindings.transcribeAlsoSinger2"),
	),
	transcribeCommand(
		"transcribeAlsoSinger3",
		["Alt", "Shift", "Digit3"],
		t("settingsDialog.keybindings.transcribeAlsoSinger3"),
	),
	transcribeCommand(
		"transcribeAlsoSinger4",
		["Alt", "Shift", "Digit4"],
		t("settingsDialog.keybindings.transcribeAlsoSinger4"),
	),
];

/** Takes the offer to repeat an earlier section under its header. */
export const cmdTranscribePasteSection = transcribeCommand(
	"transcribePasteSection",
	["Alt", "Enter"],
	t("settingsDialog.keybindings.transcribePasteSection"),
);

export const cmdTranscribePull = transcribeCommand(
	"transcribePull",
	[],
	t("settingsDialog.keybindings.transcribePull"),
);

export const cmdTranscribeRomanize = transcribeCommand(
	"transcribeRomanize",
	[],
	t("settingsDialog.keybindings.transcribeRomanize"),
);

export const cmdTranscribeCopy = transcribeCommand(
	"transcribeCopy",
	[],
	t("settingsDialog.keybindings.transcribeCopy"),
);

if (import.meta.env.DEV) {
	t("settingsDialog.keybindings.category.Transcribe");
	t("settingsDialog.keybindings.category.File");
	t("settingsDialog.keybindings.category.Edit");
	t("settingsDialog.keybindings.category.View");
	t("settingsDialog.keybindings.category.Sync");
	t("settingsDialog.keybindings.category.Audio");
	t("settingsDialog.keybindings.category.Spectrogram");
	// Menu and ribbon actions (src/modules/menu-actions) register these.
	t("settingsDialog.keybindings.category.Tools");
	t("settingsDialog.keybindings.category.Help");
	t("settingsDialog.keybindings.category.Preview");
}
