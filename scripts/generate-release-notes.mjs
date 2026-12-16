import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SECTION_BY_TYPE } from "./compile-changelog.mjs";
import { parseReleaseVersion } from "./version-utils.mjs";

const REPOSITORY = "https://github.com/spicylyrics/ttml-tool";

export const SECTION_HEADINGS = {
	new: "New",
	changed: "Changed",
	fixed: "Fixed",
};

export const sectionOf = (entry) =>
	SECTION_BY_TYPE[entry.type] ?? (entry.type ? "changed" : "new");

// "- **Lead.** Explanation", the explanation without its final period; a
// bold lead alone when there is no body. Same shape as the Discord post.
export const formatEntryLine = ({ title, body }) => {
	if (!body) return `- **${title}**`;
	const lead = /[.!?:]$/.test(title) ? title : `${title}.`;
	const text = body.replace(/\s*\n\s*/g, " ").replace(/(?<!\.)\.$/, "");
	return `- **${lead}** ${text}`;
};

const parse = (releases) =>
	typeof releases === "string" ? JSON.parse(releases) : releases;

// ## New / ## Changed / ## Fixed, empty sections left out.
const sections = (release, separator) =>
	Object.entries(SECTION_HEADINGS)
		.map(([section, heading]) => {
			const lines = release.entries
				.filter((entry) => sectionOf(entry) === section)
				.map(formatEntryLine);
			return lines.length ? [`## ${heading}`, ...lines].join("\n") : null;
		})
		.filter(Boolean)
		.join(separator);

/** GitHub release notes for one version, or null without entries. */
export const generateReleaseNotes = (releases, version) => {
	const release = parse(releases).find((item) => item.version === version);
	return release?.entries.length ? sections(release, "\n\n") : null;
};

const BETA_INTRO =
	"Betas get new features a few days before everyone else. They can have rough edges, so report what breaks and it gets fixed before the stable release";

// Repeated in every beta post on purpose, for people who join mid-cycle.
// `stable` is the version a beta tester should be on before opting in.
const betaHowToTry = (stable) =>
	[
		"## How to try it",
		`- **Desktop app.** Update to ${stable ?? "the latest stable version"}, then turn on **Beta updates** in **Preferences** › **About** and the beta installs like a normal update`,
		"- **Website.** Open <https://beta.tool.spicylyrics.org> and press **Bring my data from stable** to copy your projects and settings over. Your stable site isn't touched",
		"- **Found a problem?** Use **Help** › **Report a problem** in the beta, or post in the forum. It fills in your version for you",
		"- **Going back.** Turn **Beta updates** off and you'll move to the next stable version once it's out. On the website, export a song as TTML to bring it back to the stable site",
	].join("\n");

/**
 * The Discord announcement: no blank lines around headings, links in <>.
 * Betas are titled "v0.23.0 Beta 2", open with a line about what a beta is,
 * end with how to try one, and ping nobody.
 */
export const generateDiscordPost = (releases, version) => {
	const data = parse(releases);
	const index = data.findIndex((item) => item.version === version);
	const release = data[index];
	if (!release?.entries.length) return null;
	const previous = data[index + 1]?.version;
	const changelogLink = previous
		? `${REPOSITORY}/compare/v${previous}...v${version}`
		: `${REPOSITORY}/commits/v${version}`;
	const { base, beta } = parseReleaseVersion(version);
	const isBeta = beta !== null;
	const stable = data
		.slice(index + 1)
		.find((item) => !item.prerelease)?.version;
	return [
		`# 📝 TTML Tool v${isBeta ? `${base} Beta ${beta}` : version}`,
		...(isBeta ? [BETA_INTRO] : []),
		sections(release, "\n"),
		...(isBeta ? [betaHowToTry(stable)] : []),
		"",
		`**Full Changelog**: <${changelogLink}>`,
		...(isBeta ? [] : ["-# ||@TTML Tool Announcements||"]),
	].join("\n");
};

if (
	process.argv[1] &&
	resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
	const readArgument = (name) => {
		const index = process.argv.indexOf(name);
		return index === -1 ? undefined : process.argv[index + 1];
	};
	const version = readArgument("--version");
	const outputPath = readArgument("--output");
	// --changelog and --sectioned are accepted but ignored for older callers.
	if (!version) {
		console.error(
			"Usage: node scripts/generate-release-notes.mjs --version X.Y.Z [--discord] [--output file]",
		);
		process.exitCode = 1;
	} else {
		const generate = process.argv.includes("--discord")
			? generateDiscordPost
			: generateReleaseNotes;
		const notes = generate(
			readFileSync(
				new URL("../src/data/changelog.json", import.meta.url),
				"utf8",
			),
			version,
		);
		if (!notes) {
			console.warn(`No readable changelog entry found for v${version}.`);
			process.exitCode = 2;
		} else if (outputPath) {
			mkdirSync(dirname(resolve(outputPath)), { recursive: true });
			writeFileSync(outputPath, `${notes}\n`);
			console.log(`Generated release notes for v${version}.`);
		} else console.log(notes);
	}
}
