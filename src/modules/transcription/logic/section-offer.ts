/* The offer to repeat a section, as a button beside the cursor's row. */
import { isolateHistory } from "@codemirror/commands";
import type { Extension, Range } from "@codemirror/state";
import {
	Decoration,
	type DecorationSet,
	type EditorView,
	ViewPlugin,
	type ViewUpdate,
	WidgetType,
} from "@codemirror/view";
import { type RepeatOffer, repeatOffer } from "./repeat-section";

const offerAt = (view: EditorView): RepeatOffer | undefined => {
	const { doc, selection } = view.state;
	const { head, empty } = selection.main;
	return empty
		? repeatOffer(doc.toString().split("\n"), doc.lineAt(head).number - 1)
		: undefined;
};

/** Pastes the offered section, as one undo step. False with nothing offered. */
export function takeOffer(view: EditorView): boolean {
	const offer = offerAt(view);
	if (!offer) return false;
	const { doc } = view.state;
	const from = doc.line(offer.header + 1).from;
	const to = doc.line(offer.end).to;
	const insert = offer.lines.join("\n");
	const written = offer.lines[offer.lines.length - 1]
		? insert.length
		: insert.length - 1;
	view.dispatch({
		changes: { from, to, insert },
		selection: { anchor: from + written },
		annotations: isolateHistory.of("full"),
		userEvent: "input.section",
		scrollIntoView: true,
	});
	view.focus();
	return true;
}

class Offer extends WidgetType {
	constructor(
		readonly label: string,
		readonly className: string,
	) {
		super();
	}
	override eq(other: Offer) {
		return other.label === this.label && other.className === this.className;
	}
	override toDOM(view: EditorView) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = this.className;
		button.textContent = this.label;
		// Keeps the cursor, which says what is offered, where it is.
		button.addEventListener("mousedown", (event) => event.preventDefault());
		button.addEventListener("click", () => takeOffer(view));
		return button;
	}
	override ignoreEvent() {
		return true;
	}
}

export function sectionOffer(
	label: (type: string) => string,
	className: string,
): Extension {
	const decorate = (view: EditorView): DecorationSet => {
		const offer = offerAt(view);
		const widgets: Range<Decoration>[] = offer
			? [
					Decoration.widget({
						widget: new Offer(label(offer.type), className),
						side: 2,
					}).range(view.state.doc.lineAt(view.state.selection.main.head).to),
				]
			: [];
		return Decoration.set(widgets);
	};
	return ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = decorate(view);
			}
			update(update: ViewUpdate) {
				if (update.docChanged || update.selectionSet)
					this.decorations = decorate(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	);
}
