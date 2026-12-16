export interface ResolvedColor {
	/** `#rrggbb`, what a color input can hold. */
	hex: string;
	/** 0 to 1. Some defaults are translucent tints. */
	alpha: number;
}

export function rgbToHex(r: number, g: number, b: number): string {
	return `#${[r, g, b]
		.map((channel) =>
			Math.round(Math.min(255, Math.max(0, channel)))
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

let canvasContext: CanvasRenderingContext2D | null | undefined;

function getCanvasContext() {
	if (canvasContext === undefined) {
		canvasContext =
			document
				.createElement("canvas")
				.getContext("2d", { willReadFrequently: true }) ?? null;
		if (canvasContext) {
			canvasContext.canvas.width = 1;
			canvasContext.canvas.height = 1;
		}
	}
	return canvasContext;
}

/**
 * What a CSS color expression, like a slot's `var(--x, fallback)`, paints
 * inside `within`: so it picks up the design's remap and the classic theme
 * alike. Computed colors can come back in any color space (the design uses
 * oklch), so a pixel is painted and read back to get plain RGB.
 */
export function resolveCssColor(
	expression: string,
	within: Element,
): ResolvedColor | null {
	const context = getCanvasContext();
	if (!context) return null;
	const probe = document.createElement("span");
	probe.style.color = expression;
	probe.style.display = "none";
	within.appendChild(probe);
	const computed = getComputedStyle(probe).color;
	probe.remove();
	if (!computed) return null;
	context.clearRect(0, 0, 1, 1);
	context.fillStyle = computed;
	context.fillRect(0, 0, 1, 1);
	const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
	return { hex: rgbToHex(r, g, b), alpha: a / 255 };
}
