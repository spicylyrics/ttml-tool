/**
 * Whether an operation stopped because something newer replaced it, such as
 * another song loading. That's no failure, so there is nothing to report.
 */
export const isAbortError = (error: unknown) =>
	error instanceof DOMException && error.name === "AbortError";
