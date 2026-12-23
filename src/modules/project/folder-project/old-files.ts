import { mkdir, rename } from "@tauri-apps/plugin-fs";
import { assertSafePath } from "./manifest";

export const OLD_FILES_DIRNAME = "old";

/** `old/2026-12-06 14-05-09`: one folder per replacement, sorted by name = by time. */
export function oldFilesFolderName(date = new Date()): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
}

/** Moves a project file into `old/<date time>/` so a replacement never loses it. */
export async function moveToOldFolder(
	dir: string,
	fileName: string,
): Promise<string> {
	const target = assertSafePath(
		dir,
		`${OLD_FILES_DIRNAME}/${oldFilesFolderName()}`,
	);
	await mkdir(target, { recursive: true });
	const to = assertSafePath(target, fileName);
	await rename(assertSafePath(dir, fileName), to);
	return to;
}
