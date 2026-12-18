import { Facet } from "@codemirror/state";

/**
 * With it set, section headers stay the text they are typed as (no pill, no
 * menu), and the editor that sets it styles them itself.
 */
export const plainHeaders = Facet.define<boolean, boolean>({
	combine: (values) => values.some(Boolean),
});
