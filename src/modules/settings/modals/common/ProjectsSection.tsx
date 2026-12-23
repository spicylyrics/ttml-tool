import { Folder24Regular, Save24Regular } from "@fluentui/react-icons";
import { Box, Card, Flex, Heading, Switch, Text } from "@radix-ui/themes";
import { isTauri } from "@tauri-apps/api/core";
import type { CommonSettings } from "./useCommonSettings";
export const ProjectsSection = ({
	folderProjectsAutosave,
	setFolderProjectsAutosave,
	folderProjectsEnabled,
	setFolderProjectsEnabled,
	t,
}: Pick<
	CommonSettings,
	| "folderProjectsAutosave"
	| "setFolderProjectsAutosave"
	| "folderProjectsEnabled"
	| "setFolderProjectsEnabled"
	| "t"
>) => (
	<Flex direction="column" gap="2">
		<Heading size="4">{t("settings.group.projects", "Projects")}</Heading>

		{!isTauri() && (
			<Text size="2" color="gray">
				{t(
					"error.folderProjectRequiresDesktop",
					"The project folder feature is only available in the desktop app",
				)}
			</Text>
		)}

		<Card>
			<Text as="label">
				<Flex gap="3" align="center">
					<Folder24Regular />
					<Box flexGrow="1">
						<Flex direction="column" gap="1">
							<Flex align="center" justify="between" gap="4">
								<Text>
									{t("settings.files.folderProjects", "Folder projects")}
								</Text>
								<Switch
									checked={isTauri() && folderProjectsEnabled}
									onCheckedChange={setFolderProjectsEnabled}
									disabled={!isTauri()}
								/>
							</Flex>
							<Text size="1" color="gray">
								{t(
									"settings.files.folderProjectsDesc",
									"Open, save, and organize lyrics as project folders with a project.json manifest.",
								)}
							</Text>
						</Flex>
					</Box>
				</Flex>
			</Text>
		</Card>

		<Card
			style={{
				// Indented: it only applies while folder projects are on.
				marginLeft: "var(--space-5)",
				borderLeft: "3px solid var(--accent-9)",
				opacity: isTauri() && folderProjectsEnabled ? 1 : 0.4,
			}}
		>
			<Text as="label">
				<Flex gap="3" align="center">
					<Save24Regular />
					<Box flexGrow="1">
						<Flex direction="column" gap="1">
							<Flex align="center" justify="between" gap="4">
								<Text>
									{t(
										"settings.files.folderProjectsAutosave",
										"Save project file on auto save",
									)}
								</Text>
								<Switch
									checked={isTauri() && folderProjectsAutosave}
									onCheckedChange={setFolderProjectsAutosave}
									disabled={!isTauri() || !folderProjectsEnabled}
								/>
							</Flex>
							<Text size="1" color="gray">
								{t(
									"settings.files.folderProjectsAutosaveDesc",
									"Write the open project lyric file to disk on every auto save.",
								)}
							</Text>
						</Flex>
					</Box>
				</Flex>
			</Text>
		</Card>
	</Flex>
);
