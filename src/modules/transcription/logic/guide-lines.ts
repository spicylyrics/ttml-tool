/*
 * The original line shown dimmed on the empty row that stands for it. It is
 * drawn, not typed, so it is never saved or copied. A line one voice sings
 * whole takes that formatting as soon as something is typed on it.
 */
import { EditorState, type Extension, type Range } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	type EditorView,
	ViewPlugin,
	type ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { originalRows } from "./parallel";
import { BOLD, ITALIC, lineVoice, readVoices, writeVoices } from "./voice-tags";

/** The tags that write a voice, as the pair around its text. */
export function voiceTags(voice: number): [open: string, close: string] {
	const [open, close] = writeVoices("x", [voice]).out.split("x");
	return [open, close];
}

class Ghost extends WidgetType {
	constructor(
		readonly line: string,
		readonly className: string,
	) {
		super();
	}
	override eq(other: Ghost) {
		return other.line === this.line && other.className === this.className;
	}
	override toDOM() {
		const span = document.createElement("span");
		span.className = this.className;
		span.textContent = readVoices(this.line).plain;
		const voice = lineVoice(this.line) ?? 0;
		if (voice & ITALIC) span.style.fontStyle = "italic";
		if (voice & BOLD) span.style.fontWeight = "700";
		return span;
	}
}

function decorate(
	view: EditorView,
	original: string,
	className: string,
): DecorationSet {
	const { doc } = view.state;
	const lines = originalRows(doc.toString(), original);
	const ghosts: Range<Decoration>[] = [];
	lines.forEach((line, row) => {
		const { from, length } = doc.line(row + 1);
		if (line && !length)
			ghosts.push(
				Decoration.widget({
					widget: new Ghost(line, className),
					side: 1,
				}).range(from),
			);
	});
	return Decoration.set(ghosts);
}

export function guideLines(original: string, className: string): Extension {
	return [
		ViewPlugin.fromClass(
			class {
				decorations: DecorationSet;
				constructor(view: EditorView) {
					this.decorations = decorate(view, original, className);
				}
				update(update: ViewUpdate) {
					if (update.docChanged)
						this.decorations = decorate(update.view, original, className);
				}
			},
			{ decorations: (plugin) => plugin.decorations },
		),
		EditorState.transactionFilter.of((transaction) => {
			// Not while an input method is composing: moving its text breaks it.
			if (
				!transaction.docChanged ||
				!(
					transaction.isUserEvent("input.type") ||
					transaction.isUserEvent("input.paste")
				) ||
				transaction.isUserEvent("input.type.compose")
			)
				return transaction;
			const typed: { from: number; to: number; text: string }[] = [];
			transaction.changes.iterChanges((from, to, _a, _b, inserted) =>
				typed.push({ from, to, text: inserted.toString() }),
			);
			if (typed.length !== 1) return transaction;
			const [{ from, to, text }] = typed;
			const { doc } = transaction.startState;
			const line = doc.lineAt(from);
			if (line.length || from !== to || !text.trim() || /[\n<[]/.test(text))
				return transaction;
			const source = originalRows(doc.toString(), original)[line.number - 1];
			const voice = source ? lineVoice(source) : undefined;
			if (!voice) return transaction;
			const [open, close] = voiceTags(voice);
			return {
				changes: { from, insert: open + text + close },
				selection: { anchor: from + open.length + text.length },
				userEvent: "input.type",
				scrollIntoView: true,
			};
		}),
	];
}
