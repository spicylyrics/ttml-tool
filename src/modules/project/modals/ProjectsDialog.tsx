import {
	AddRegular,
	Archive24Regular,
	ArrowSwapRegular,
	BranchFork24Regular,
	BranchForkRegular,
	ClockRegular,
	DeleteRegular,
	Dismiss24Regular,
	Document24Regular,
	DocumentRegular,
	Folder24Regular,
	FolderOpenRegular,
	FolderSearchRegular,
	LinkRegular,
	MusicNote1Regular,
	MusicNote224Regular,
	Rename24Regular,
	SaveRegular,
	Search24Regular,
} from "@fluentui/react-icons";
import {
	Badge,
	Button,
	Card,
	Dialog,
	DropdownMenu,
	Flex,
	Grid,
	Heading,
	IconButton,
	Switch,
	Tabs,
	Text,
	TextField,
} from "@radix-ui/themes";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useAtom, useAtomValue, useSetAtom, useStore } from "jotai";
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "react-toastify";
import panelStyles from "$/components/Panel/index.module.css";
import {
	getLinkedBackupInfo,
	type LinkedBackupInfo,
} from "$/modules/project/folder-project/linked-backup";
import {
	type LinkedProjectEntry,
	listLinkedProjects,
	removeLinkedProject,
} from "$/modules/project/folder-project/linked-projects";
import {
	createProjectVersion,
	groupByMainProject,
	listProjectVersions,
	listVersionsOfDir,
	type ProjectVersionEntry,
	replaceProjectAudio,
	sameDir,
	versionsOfAll,
} from "$/modules/project/folder-project/project-versions";
import {
	getRecentProjectFileStatus,
	getRecentProjects,
	type RecentProjectEntry,
	type RecentProjectFileStatus,
	removeRecentProject,
} from "$/modules/project/folder-project/recent-projects";
import { relocateRecentProjectFlow } from "$/modules/project/folder-project/relocate-project";
import {
	activeProjectDirAtom,
	activeProjectManifestAtom,
	projectAudioFileAtom,
	workspaceDirAtom,
	workspaceProjectsAtom,
	workspaceScanningAtom,
} from "$/modules/project/folder-project/state";
import type { ProjectManifest } from "$/modules/project/folder-project/types";
import { useFolderProject } from "$/modules/project/folder-project/useFolderProject";
import layout from "$/modules/settings/modals/settings.module.css";
import { projectKeepOldFilesAtom } from "$/modules/settings/states";
import { confirmDialogAtom, projectsDialogAtom } from "$/states/dialogs";
import { lyricLinesAtom } from "$/states/main";
import { error as logError } from "$/utils/logging";

type Tab = "project" | "recent" | "linked" | "workspace";
const RelativeTime = ({ timestamp }: { timestamp: number }) => {
	const { t } = useTranslation();
	if (timestamp === 0) return t("workspace.unknown", "Unknown");
	const diff = Date.now() - timestamp;
	const minutes = Math.floor(diff / 60000);
	const hours = Math.floor(minutes / 60);
	const days = Math.floor(hours / 24);
	if (days > 0)
		return t(
			"time.daysAgo",
			"{count, plural, one {# day ago} other {# days ago}}",
			{ count: days },
		);
	if (hours > 0)
		return t(
			"time.hoursAgo",
			"{count, plural, one {# hour ago} other {# hours ago}}",
			{ count: hours },
		);
	if (minutes > 0)
		return t(
			"time.minutesAgo",
			"{count, plural, one {# minute ago} other {# minutes ago}}",
			{ count: minutes },
		);
	return t("time.justNow", "just now");
};

const matchesQuery = (query: string, ...fields: (string | undefined)[]) => {
	const needle = query.trim().toLowerCase();
	return (
		!needle || fields.some((field) => field?.toLowerCase().includes(needle))
	);
};

const FileBadge = ({
	kind,
	name,
	missing,
}: {
	kind: "lyric" | "audio";
	name: string;
	missing: boolean;
}) => {
	const { t } = useTranslation();
	const Icon = kind === "lyric" ? DocumentRegular : MusicNote1Regular;
	const label = name
		? missing
			? t("projectBrowser.fileMissing", "{file} (missing)", { file: name })
			: name
		: kind === "lyric"
			? t("projectBrowser.noLyric", "No lyrics")
			: t("projectBrowser.noAudio", "No audio");
	return (
		<Badge
			variant="soft"
			color={missing ? "red" : undefined}
			title={label}
			style={{ maxWidth: "100%" }}
		>
			<Icon fontSize={10} style={{ flexShrink: 0 }} />
			<span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
				{label}
			</span>
		</Badge>
	);
};

const LinkedBadge = () => {
	const { t } = useTranslation();
	return (
		<Badge variant="soft" color="iris">
			<LinkRegular fontSize={10} />{" "}
			{t("projectsDialog.linkedBadge", "Linked files")}
		</Badge>
	);
};

export const ProjectsDialog = () => {
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useAtom(projectsDialogAtom);
	const [activeTab, setActiveTab] = useState<Tab>("project");
	const [query, setQuery] = useState("");

	const close = () => setIsOpen(false);
	const pages: {
		value: Tab;
		label: string;
		icon: ReactNode;
		content: ReactNode;
	}[] = [
		{
			value: "project",
			label: t("projectsDialog.tabProject", "Project"),
			icon: <DocumentRegular />,
			content: <ProjectTab onClose={close} />,
		},
		{
			value: "recent",
			label: t("projectsDialog.tabRecent", "Recent"),
			icon: <ClockRegular />,
			content: <RecentTab query={query} onClose={close} />,
		},
		{
			value: "linked",
			label: t("projectsDialog.tabLinked", "Linked"),
			icon: <LinkRegular />,
			content: <LinkedTab query={query} onClose={close} />,
		},
		{
			value: "workspace",
			label: t("projectsDialog.tabWorkspace", "Workspace"),
			icon: <FolderOpenRegular />,
			content: <WorkspaceTab query={query} onClose={close} />,
		},
	];

	return (
		<Dialog.Root open={isOpen} onOpenChange={setIsOpen}>
			<Dialog.Content
				maxWidth="1040px"
				className={layout.dialogContent}
				aria-describedby={undefined}
			>
				<Tabs.Root
					value={activeTab}
					onValueChange={(v) => setActiveTab(v as Tab)}
					orientation="vertical"
					className={layout.settingsLayout}
				>
					<aside className={layout.sidebar}>
						<Dialog.Title className={layout.sidebarTitle}>
							{t("projectsDialog.title", "Projects")}
						</Dialog.Title>
						<TextField.Root
							className={layout.searchField}
							value={query}
							onChange={(e) => {
								setQuery(e.target.value);
								// Search filters the project lists, so show one.
								if (activeTab === "project") setActiveTab("recent");
							}}
							placeholder={t(
								"projectsDialog.searchProjects",
								"Search projects",
							)}
							aria-label={t(
								"projectsDialog.searchPlaceholder",
								"Search by name or location",
							)}
						>
							<TextField.Slot>
								<Search24Regular width="18" height="18" />
							</TextField.Slot>
						</TextField.Root>
						<Tabs.List
							className={layout.navigation}
							aria-label={t("projectsDialog.title", "Projects")}
						>
							{pages.map((page) => (
								<Tabs.Trigger
									key={page.value}
									value={page.value}
									className={layout.navigationItem}
								>
									<span className={layout.navigationIcon} aria-hidden="true">
										{page.icon}
									</span>
									<span className={layout.navigationLabel}>{page.label}</span>
								</Tabs.Trigger>
							))}
						</Tabs.List>
					</aside>

					<main className={layout.contentPane}>
						<Dialog.Close>
							<IconButton
								variant="ghost"
								color="gray"
								className={layout.close}
								aria-label={t("common.close", "Close")}
							>
								<Dismiss24Regular width="20" height="20" />
							</IconButton>
						</Dialog.Close>
						{pages.map(({ value, label, content }) => (
							<Tabs.Content
								key={value}
								value={value}
								className={layout.tabContent}
							>
								<div className={layout.page}>
									<Heading as="h2" size="7" className={layout.pageTitle}>
										{label}
									</Heading>
									<div className={layout.pageBody}>{content}</div>
								</div>
							</Tabs.Content>
						))}
					</main>
				</Tabs.Root>
			</Dialog.Content>
		</Dialog.Root>
	);
};

/** A titled group of rows, laid out like the groups in Preferences. */
const SettingsGroup = ({
	title,
	actions,
	children,
}: {
	title: string;
	actions?: ReactNode;
	children: ReactNode;
}) => (
	<Flex direction="column" gap="2">
		<Flex align="center" justify="between" gap="3">
			<Heading size="4">{title}</Heading>
			{actions && <Flex gap="2">{actions}</Flex>}
		</Flex>
		{children}
	</Flex>
);

/** Two rows side by side, so a page fits without scrolling. */
const RowPair = ({ children }: { children: ReactNode }) => (
	<Grid columns="2" gap="2">
		{children}
	</Grid>
);

/**
 * One Preferences-style row: icon, title, optional description, and a control
 * on the right (or below the title with `stacked`).
 */
const SettingRow = ({
	icon,
	title,
	description,
	stacked = false,
	selected = false,
	children,
}: {
	icon: ReactNode;
	title: string;
	description?: string;
	stacked?: boolean;
	/** Ring plus tint, as on other picked cards. Pair it with a visible mark. */
	selected?: boolean;
	children?: ReactNode;
}) => (
	<Card className={selected ? panelStyles.selected : undefined}>
		<Flex gap="3" align="center">
			<Flex flexShrink="0">{icon}</Flex>
			<Flex direction="column" gap="1" flexGrow="1" style={{ minWidth: 0 }}>
				<Text>{title}</Text>
				{description && (
					<Text size="1" color="gray" truncate title={description}>
						{description}
					</Text>
				)}
				{stacked && children}
			</Flex>
			{!stacked && children && <Flex flexShrink="0">{children}</Flex>}
		</Flex>
	</Card>
);

const ProjectTab = ({ onClose }: { onClose: () => void }) => {
	const { t } = useTranslation();
	const activeDir = useAtomValue(activeProjectDirAtom);
	const manifest = useAtomValue(activeProjectManifestAtom);
	const lyricLines = useAtomValue(lyricLinesAtom);
	const projectAudioFile = useAtomValue(projectAudioFileAtom);
	const { createProject, saveProject, renameProject, openProject } =
		useFolderProject();
	const store = useStore();
	const [keepOldFiles, setKeepOldFiles] = useAtom(projectKeepOldFilesAtom);
	const [projectName, setProjectName] = useState("");

	useEffect(() => {
		setProjectName(manifest?.name || "");
	}, [manifest]);

	const hasAudio = projectAudioFile !== null || Boolean(manifest?.audioFile);
	const hasLyric = lyricLines.lyricLines.length > 0;
	const linked = manifest?.linked;

	const handleSave = useCallback(async () => {
		const trimmed = projectName.trim();
		if (trimmed && trimmed !== manifest?.name) {
			await renameProject(trimmed);
		}
		await saveProject();
		onClose();
	}, [saveProject, renameProject, projectName, manifest, onClose]);

	const handleBrowse = useCallback(() => {
		onClose();
		openProject();
	}, [openProject, onClose]);

	const handleCreate = useCallback(async () => {
		onClose();
		await createProject();
	}, [createProject, onClose]);

	const handleReplaceAudio = useCallback(() => {
		replaceProjectAudio(
			store,
			t as (key: string, fallback?: string) => string,
		).catch((e) => logError("Failed to replace project audio", e));
	}, [store, t]);

	if (!activeDir) {
		return (
			<Flex
				direction="column"
				align="center"
				justify="center"
				gap="3"
				style={{ minHeight: 200 }}
			>
				<Text color="gray">
					{t("projectsDialog.noProject", "No project is currently open")}
				</Text>
				<Flex gap="2">
					<Button variant="soft" onClick={handleCreate}>
						{t("projectsDialog.createNew", "New project")}
					</Button>
					<Button variant="soft" onClick={handleBrowse}>
						<FolderOpenRegular />{" "}
						{t("projectsDialog.openFolder", "Open folder")}
					</Button>
				</Flex>
			</Flex>
		);
	}

	return (
		<>
			<SettingsGroup
				title={t("projectsDialog.groupDetails", "Details")}
				actions={
					<>
						<Button variant="soft" size="1" onClick={handleBrowse}>
							<FolderOpenRegular /> {t("projectsDialog.browse", "Browse…")}
						</Button>
						<Button size="1" onClick={handleSave}>
							<SaveRegular /> {t("projectsDialog.save", "Save")}
						</Button>
					</>
				}
			>
				<RowPair>
					<SettingRow
						icon={<Rename24Regular />}
						title={t("projectsDialog.name", "Name")}
						stacked
					>
						<TextField.Root
							size="1"
							value={projectName}
							onChange={(e) => setProjectName(e.target.value)}
							aria-label={t("projectsDialog.name", "Name")}
						/>
					</SettingRow>
					<SettingRow
						icon={<Folder24Regular />}
						title={
							linked
								? t("projectsDialog.linkedBadge", "Linked files")
								: t("projectsDialog.folderBadge", "Project folder")
						}
						description={activeDir}
					/>
				</RowPair>
			</SettingsGroup>

			<SettingsGroup title={t("projectsDialog.groupFiles", "Files")}>
				<RowPair>
					<SettingRow
						icon={<MusicNote224Regular />}
						title={t("projectsDialog.audio", "Audio")}
						description={
							linked?.audioPath ??
							(hasAudio
								? manifest?.audioFile || projectAudioFile?.name
								: t("projectBrowser.noAudio", "No audio"))
						}
					>
						{!linked && (
							<Button size="1" variant="soft" onClick={handleReplaceAudio}>
								<ArrowSwapRegular />{" "}
								{t("projectsDialog.replaceAudio", "Change audio")}
							</Button>
						)}
					</SettingRow>
					<SettingRow
						icon={<Document24Regular />}
						title={t("projectsDialog.lyrics", "Lyrics")}
						description={
							linked?.lyricPath ??
							(manifest?.lyricFile || t("projectBrowser.noLyric", "No lyrics"))
						}
					>
						{hasLyric && (
							<Badge variant="soft" color="gray">
								{t(
									"projectsDialog.lineCount",
									"{count, plural, one {# line} other {# lines}}",
									{ count: lyricLines.lyricLines.length },
								)}
							</Badge>
						)}
					</SettingRow>
				</RowPair>
			</SettingsGroup>

			{!linked && manifest && (
				<VersionsSection
					activeDir={activeDir}
					manifest={manifest}
					onClose={onClose}
				/>
			)}

			{!linked && (
				<SettingsGroup title={t("projectsDialog.groupOptions", "Options")}>
					<SettingRow
						icon={<Archive24Regular />}
						title={t("projectsDialog.keepOldFiles", "Keep old files")}
						description={t(
							"projectsDialog.keepOldFilesDesc",
							"When audio or lyrics are replaced, move the old file into the old folder, sorted by date and time",
						)}
					>
						<Switch
							checked={keepOldFiles}
							onCheckedChange={setKeepOldFiles}
							aria-label={t("projectsDialog.keepOldFiles", "Keep old files")}
						/>
					</SettingRow>
				</SettingsGroup>
			)}
		</>
	);
};

const VersionsSection = ({
	activeDir,
	manifest,
	onClose,
}: {
	activeDir: string;
	manifest: ProjectManifest;
	onClose: () => void;
}) => {
	const { t } = useTranslation();
	const store = useStore();
	const { openProjectFromDir } = useFolderProject();
	const [versions, setVersions] = useState<ProjectVersionEntry[]>([]);
	const [label, setLabel] = useState("");
	const [creating, setCreating] = useState(false);

	useEffect(() => {
		let cancelled = false;
		listProjectVersions(activeDir, manifest)
			.then((list) => {
				if (!cancelled) setVersions(list);
			})
			.catch((e) => logError("Failed to list project versions", e));
		return () => {
			cancelled = true;
		};
	}, [activeDir, manifest]);

	const handleCreate = useCallback(async () => {
		setCreating(true);
		try {
			const created = await createProjectVersion(
				store,
				t as (key: string, fallback?: string) => string,
				label,
			);
			if (created) setLabel("");
		} finally {
			setCreating(false);
		}
	}, [store, t, label]);

	const handleOpen = useCallback(
		(dir: string) => {
			onClose();
			openProjectFromDir(dir);
		},
		[openProjectFromDir, onClose],
	);

	return (
		<SettingsGroup title={t("projectsDialog.versions", "Versions")}>
			<RowPair>
				{versions.map((version) => {
					const current = sameDir(version.dir, activeDir);
					return (
						<SettingRow
							key={version.dir}
							selected={current}
							icon={<BranchFork24Regular />}
							title={
								version.variant ??
								t("projectsDialog.mainVersion", "Main version")
							}
							description={version.name}
						>
							{current ? (
								<Badge variant="soft">
									{t("projectsDialog.versionOpen", "Open")}
								</Badge>
							) : (
								<Button
									size="1"
									variant="soft"
									onClick={() => handleOpen(version.dir)}
								>
									{t("projectsDialog.openVersion", "Switch")}
								</Button>
							)}
						</SettingRow>
					);
				})}
			</RowPair>
			<SettingRow
				icon={<AddRegular fontSize={24} />}
				title={t("projectsDialog.newVersion", "New version")}
				description={t(
					"projectsDialog.versionHint",
					"Saves this project, then copies its lyrics and audio into a subfolder you can edit on its own",
				)}
			>
				<Flex gap="2" align="center">
					<TextField.Root
						size="1"
						value={label}
						onChange={(e) => setLabel(e.target.value)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && label.trim() && !creating)
								handleCreate();
						}}
						placeholder={t(
							"projectsDialog.versionPlaceholder",
							"Version name, e.g. Censored",
						)}
						aria-label={t("projectsDialog.versionName", "Version name")}
						style={{ width: 220 }}
					/>
					<Button
						size="1"
						variant="soft"
						disabled={!label.trim() || creating}
						onClick={handleCreate}
					>
						<AddRegular /> {t("projectsDialog.createVersion", "Create")}
					</Button>
				</Flex>
			</SettingRow>
		</SettingsGroup>
	);
};

/** Versions of each listed folder, read from disk; refreshed when the list changes. */
/** Versions read last time, so reopening the list shows it grouped at once. */
const versionsCache = new Map<string, ProjectVersionEntry[]>();

/**
 * Versions of every listed project, or null until they are read, so the list
 * never shows each version as its own entry first and then folds them.
 */
const useVersionsByDir = (dirs: string[]) => {
	const [, setReadCount] = useState(0);
	const key = dirs.join("\n");
	useEffect(() => {
		let cancelled = false;
		const list = key ? key.split("\n") : [];
		Promise.all(list.map(listVersionsOfDir))
			.then((versions) => {
				for (const [i, dir] of list.entries())
					versionsCache.set(dir, versions[i]);
			})
			.catch((e) => {
				logError("Failed to list project versions", e);
				for (const dir of list)
					if (!versionsCache.has(dir)) versionsCache.set(dir, []);
			})
			.finally(() => {
				if (!cancelled) setReadCount((n) => n + 1);
			});
		return () => {
			cancelled = true;
		};
	}, [key]);
	return versionsOfAll(dirs, versionsCache);
};

/** "3 versions" with an arrow that lists them, to open one directly. */
const VersionsMenu = ({
	versions,
	onOpen,
}: {
	versions: ProjectVersionEntry[];
	onOpen: (dir: string) => void;
}) => {
	const { t } = useTranslation();
	const activeDir = useAtomValue(activeProjectDirAtom);
	if (versions.length < 2) return null;
	return (
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				<Button
					size="1"
					variant="soft"
					color="gray"
					onClick={(e) => e.stopPropagation()}
					title={t("projectsDialog.switchVersion", "Open a version")}
				>
					<BranchForkRegular fontSize={12} />
					{t(
						"projectsDialog.versionCount",
						"{count, plural, one {# version} other {# versions}}",
						{ count: versions.length },
					)}
					<DropdownMenu.TriggerIcon />
				</Button>
			</DropdownMenu.Trigger>
			{/* The menu renders in a portal, but React still bubbles its clicks to the card. */}
			<DropdownMenu.Content onClick={(e) => e.stopPropagation()}>
				{versions.map((version) => {
					const open = activeDir ? sameDir(version.dir, activeDir) : false;
					return (
						<DropdownMenu.Item
							key={version.dir}
							disabled={open}
							shortcut={
								open ? t("projectsDialog.versionOpen", "Open") : undefined
							}
							onSelect={() => onOpen(version.dir)}
						>
							{version.variant ??
								t("projectsDialog.mainVersion", "Main version")}
						</DropdownMenu.Item>
					);
				})}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	);
};

const RecentTab = ({
	query,
	onClose,
}: {
	query: string;
	onClose: () => void;
}) => {
	const { t: rawT } = useTranslation();
	const t = rawT as (key: string, fallback?: string) => string;
	const store = useStore();
	const setConfirmDialog = useSetAtom(confirmDialogAtom);
	const [projects, setProjects] = useState<RecentProjectEntry[]>([]);
	const [fileStatus, setFileStatus] = useState<
		Record<string, RecentProjectFileStatus | null>
	>({});
	const [loading, setLoading] = useState(false);
	const [busyDir, setBusyDir] = useState<string | null>(null);
	const { openProjectFromDir } = useFolderProject();

	const loadProjects = useCallback(async () => {
		setLoading(true);
		try {
			const list = await getRecentProjects();
			setProjects(list);
			const statuses = await Promise.all(
				list.map((p) => getRecentProjectFileStatus(p)),
			);
			setFileStatus(
				Object.fromEntries(list.map((p, i) => [p.dir, statuses[i]])),
			);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadProjects();
	}, [loadProjects]);

	useEffect(() => {
		const handleFocus = () => loadProjects();
		window.addEventListener("focus", handleFocus);
		return () => window.removeEventListener("focus", handleFocus);
	}, [loadProjects]);

	const handleOpen = useCallback(
		(dir: string) => {
			onClose();
			openProjectFromDir(dir);
		},
		[openProjectFromDir, onClose],
	);

	const handleRelocate = useCallback(
		async (e: React.MouseEvent, dir: string) => {
			e.stopPropagation();
			setBusyDir(dir);
			try {
				if (await relocateRecentProjectFlow(store, t, dir)) {
					await loadProjects();
				}
			} finally {
				setBusyDir(null);
			}
		},
		[loadProjects, store, t],
	);

	const handleRemove = useCallback(
		(e: React.MouseEvent, entries: RecentProjectEntry[]) => {
			e.stopPropagation();
			setConfirmDialog({
				open: true,
				title: t("projectsDialog.removeRecentTitle", "Remove recent project?"),
				description: t(
					"projectsDialog.removeRecentDescription",
					"The project is removed from this list. Your TTML and audio files are not deleted.",
				),
				onConfirm: async () => {
					// One entry stands for every version of the song.
					for (const entry of entries) await removeRecentProject(entry.dir);
					await loadProjects();
				},
			});
		},
		[loadProjects, setConfirmDialog, t],
	);

	const visible = projects.filter((p) =>
		matchesQuery(
			query,
			p.name,
			p.dir,
			p.linked?.lyricPath,
			p.linked?.audioPath,
		),
	);
	const versionsByDir = useVersionsByDir(projects.map((p) => p.dir));
	const groups = versionsByDir
		? groupByMainProject(visible, versionsByDir)
		: null;

	return (
		<Flex direction="column" gap="2">
			{visible.length === 0 || !groups ? (
				<Text size="2" color="gray" align="center" my="4" as="div">
					{loading || !groups
						? t("projectsDialog.loading", "Loading…")
						: projects.length > 0
							? t("projectsDialog.noMatches", "No projects match your search")
							: t("projectsDialog.noRecent", "No recent projects")}
				</Text>
			) : (
				groups.map(({ entry: p, members, versions }) => {
					const status = fileStatus[p.dir];
					const lyricMissing = status ? !status.lyricFileExists : false;
					const audioMissing = status ? !status.audioFileExists : false;
					return (
						<Card
							key={p.dir}
							variant="surface"
							onClick={() => handleOpen(p.dir)}
							style={{ cursor: "pointer" }}
						>
							<Flex justify="between" align="center" gap="3">
								<Flex
									direction="column"
									gap="1"
									style={{ flexGrow: 1, minWidth: 0, overflow: "hidden" }}
								>
									<Text weight="bold" truncate>
										{p.name}
									</Text>
									<Text size="1" color="gray" truncate>
										{p.linked?.lyricPath ?? p.dir}
									</Text>
									<Flex gap="2" mt="1" wrap="wrap">
										{p.linked && <LinkedBadge />}
										<FileBadge
											kind="lyric"
											name={p.lyricFile}
											missing={lyricMissing}
										/>
										<FileBadge
											kind="audio"
											name={p.audioFile}
											missing={audioMissing}
										/>
										<Flex gap="1" align="center">
											<ClockRegular fontSize={10} />
											<Text size="1" color="gray">
												<RelativeTime timestamp={p.updatedAt ?? p.lastOpened} />
											</Text>
										</Flex>
										<VersionsMenu versions={versions} onOpen={handleOpen} />
									</Flex>
								</Flex>
								<Flex gap="1" align="center" style={{ flexShrink: 0 }}>
									{!p.linked && isTauri() && (
										<IconButton
											size="1"
											variant="ghost"
											color="gray"
											disabled={busyDir !== null}
											aria-label={t(
												"projectsDialog.relocateProject",
												"Relocate project folder",
											)}
											title={t(
												"projectsDialog.relocateProject",
												"Relocate project folder",
											)}
											onClick={(e) => handleRelocate(e, p.dir)}
										>
											<FolderSearchRegular />
										</IconButton>
									)}
									<IconButton
										size="1"
										variant="ghost"
										color="red"
										disabled={busyDir !== null}
										aria-label={t(
											"projectsDialog.removeRecent",
											"Remove from recent projects",
										)}
										title={t(
											"projectsDialog.removeRecent",
											"Remove from recent projects",
										)}
										onClick={(e) => handleRemove(e, members)}
									>
										<DeleteRegular />
									</IconButton>
								</Flex>
							</Flex>
						</Card>
					);
				})
			)}
		</Flex>
	);
};

const LinkedTab = ({
	query,
	onClose,
}: {
	query: string;
	onClose: () => void;
}) => {
	const { t } = useTranslation();
	const store = useStore();
	const activeDir = useAtomValue(activeProjectDirAtom);
	const setConfirmDialog = useSetAtom(confirmDialogAtom);
	const [projects, setProjects] = useState<LinkedProjectEntry[]>([]);
	const [fileStatus, setFileStatus] = useState<
		Record<string, RecentProjectFileStatus | null>
	>({});
	const [backups, setBackups] = useState<Record<string, LinkedBackupInfo>>({});
	const [loading, setLoading] = useState(false);
	const { openProjectFromDir } = useFolderProject();

	const loadProjects = useCallback(async () => {
		setLoading(true);
		try {
			const list = await listLinkedProjects();
			setProjects(list);
			const statuses = await Promise.all(
				list.map(({ dir, manifest }) =>
					getRecentProjectFileStatus({
						dir,
						name: manifest.name,
						audioFile: manifest.audioFile,
						lyricFile: manifest.lyricFile,
						lastOpened: 0,
						linked: manifest.linked,
					}),
				),
			);
			setFileStatus(
				Object.fromEntries(list.map((p, i) => [p.dir, statuses[i]])),
			);
			const backupInfos = await Promise.all(
				list.map(({ dir }) => getLinkedBackupInfo(dir)),
			);
			setBackups(
				Object.fromEntries(list.map((p, i) => [p.dir, backupInfos[i]])),
			);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadProjects();
	}, [loadProjects]);

	useEffect(() => {
		const handleFocus = () => loadProjects();
		window.addEventListener("focus", handleFocus);
		return () => window.removeEventListener("focus", handleFocus);
	}, [loadProjects]);

	const handleOpen = useCallback(
		(dir: string) => {
			onClose();
			openProjectFromDir(dir);
		},
		[openProjectFromDir, onClose],
	);

	const handleOpenBackupDir = useCallback(
		(e: React.MouseEvent, dir: string) => {
			e.stopPropagation();
			invoke("open_linked_project_dir", { dir }).catch((err) => {
				logError("Failed to open the linked project folder", err);
				toast.error(t("error.openFolderFailed", "Could not open the folder"));
			});
		},
		[t],
	);

	const handleRemove = useCallback(
		(e: React.MouseEvent, entry: LinkedProjectEntry) => {
			e.stopPropagation();
			setConfirmDialog({
				open: true,
				title: t("projectsDialog.removeLinkTitle", "Remove linked project?"),
				description: t(
					"projectsDialog.removeLinkDescription",
					"The project entry is removed from the app. Your TTML and audio files are not deleted.",
				),
				// Removing deletes the app's copy (manifest and original TTML backup).
				checkbox: {
					label: t(
						"projectsDialog.removeLinkKeepFiles",
						"Keep the project data and the original TTML backup in the old folder",
					),
					checked: store.get(projectKeepOldFilesAtom) === true,
				},
				onConfirm: async (keepFiles) => {
					try {
						await removeLinkedProject(entry.dir, { keepFiles });
					} catch (err) {
						logError("Failed to remove linked project", err);
					}
					await loadProjects();
				},
			});
		},
		[loadProjects, setConfirmDialog, store, t],
	);

	const visible = projects.filter(({ manifest }) =>
		matchesQuery(
			query,
			manifest.name,
			manifest.linked.lyricPath,
			manifest.linked.audioPath,
		),
	);

	return (
		<Flex direction="column" gap="2" style={{ flexGrow: 1, minHeight: 0 }}>
			<Flex justify="between" align="center" gap="3">
				<Text size="1" color="gray" as="div">
					{t(
						"projectsDialog.linkedHint",
						"Projects that keep their TTML and audio in their original folders. Create one by choosing Keep files in place when the app offers to create a project.",
					)}
				</Text>
				{isTauri() && (
					<Button
						size="1"
						variant="soft"
						style={{ flexShrink: 0 }}
						onClick={() =>
							invoke("open_linked_projects_folder").catch((err) =>
								logError("Failed to open the linked projects folder", err),
							)
						}
					>
						<FolderOpenRegular />
						{t("projectsDialog.openLinkedFolder", "Open projects folder")}
					</Button>
				)}
			</Flex>
			<Flex direction="column" gap="2">
				{visible.length === 0 ? (
					<Text size="2" color="gray" align="center" my="4" as="div">
						{loading
							? t("projectsDialog.loading", "Loading…")
							: projects.length > 0
								? t("projectsDialog.noMatches", "No projects match your search")
								: t("projectsDialog.noLinked", "No linked projects yet")}
					</Text>
				) : (
					visible.map((entry) => {
						const { dir, manifest } = entry;
						const status = fileStatus[dir];
						const backup = backups[dir];
						return (
							<Card
								key={dir}
								variant="surface"
								onClick={() => handleOpen(dir)}
								style={{ cursor: "pointer" }}
							>
								<Flex justify="between" align="center" gap="3">
									<Flex
										direction="column"
										gap="1"
										style={{ flexGrow: 1, minWidth: 0, overflow: "hidden" }}
									>
										<Text weight="bold" truncate>
											{manifest.name}
										</Text>
										<Text size="1" color="gray" truncate>
											{manifest.linked.lyricPath}
										</Text>
										<Text size="1" color="gray" truncate>
											{manifest.linked.audioPath}
										</Text>
										<Flex gap="2" mt="1" wrap="wrap">
											<FileBadge
												kind="lyric"
												name={manifest.lyricFile}
												missing={status ? !status.lyricFileExists : false}
											/>
											<FileBadge
												kind="audio"
												name={manifest.audioFile}
												missing={status ? !status.audioFileExists : false}
											/>
											{backup?.exists && backup.mtimeMs != null && (
												<Button
													size="1"
													variant="soft"
													color="iris"
													onClick={(e) => handleOpenBackupDir(e, dir)}
													title={t(
														"projectsDialog.showBackup",
														"Show backup location",
													)}
												>
													<FolderOpenRegular fontSize={10} />
													<Text size="1">
														{new Date(backup.mtimeMs).toLocaleString()}
													</Text>
												</Button>
											)}
											<Flex gap="1" align="center">
												<ClockRegular fontSize={10} />
												<Text size="1" color="gray">
													<RelativeTime timestamp={manifest.updatedAt ?? 0} />
												</Text>
											</Flex>
										</Flex>
									</Flex>
									<IconButton
										size="1"
										variant="ghost"
										color="gray"
										disabled={dir === activeDir}
										aria-label={t(
											"projectsDialog.removeLinkTitle",
											"Remove linked project?",
										)}
										onClick={(e) => handleRemove(e, entry)}
									>
										<DeleteRegular />
									</IconButton>
								</Flex>
							</Card>
						);
					})
				)}
			</Flex>
		</Flex>
	);
};

const WorkspaceTab = ({
	query,
	onClose,
}: {
	query: string;
	onClose: () => void;
}) => {
	const { t } = useTranslation();
	const [projects] = useAtom(workspaceProjectsAtom);
	const [dir] = useAtom(workspaceDirAtom);
	const [scanning] = useAtom(workspaceScanningAtom);
	const { openWorkspace, rescanWorkspace, openProjectFromDir } =
		useFolderProject();

	useEffect(() => {
		if (dir) rescanWorkspace();
	}, [dir, rescanWorkspace]);

	useEffect(() => {
		if (!dir) return;
		const handleFocus = () => rescanWorkspace();
		window.addEventListener("focus", handleFocus);
		return () => window.removeEventListener("focus", handleFocus);
	}, [dir, rescanWorkspace]);

	const handleOpen = useCallback(
		(dir: string) => {
			onClose();
			openProjectFromDir(dir);
		},
		[openProjectFromDir, onClose],
	);

	const handleScan = useCallback(() => {
		void openWorkspace();
	}, [openWorkspace]);

	const visible = projects.filter((project) =>
		matchesQuery(query, project.name, project.dir),
	);
	const versionsByDir = useVersionsByDir(projects.map((p) => p.dir));
	const groups = versionsByDir
		? groupByMainProject(visible, versionsByDir)
		: null;

	return (
		<Flex direction="column" gap="2">
			<Flex justify="between" align="center" gap="3">
				<Text size="1" color="gray" truncate title={dir ?? undefined}>
					{dir
						? projects.length > 0
							? `${dir} · ${t(
									"workspace.foundCount",
									"{count, plural, one {# project found} other {# projects found}}",
									{ count: projects.length },
								)}`
							: dir
						: ""}
				</Text>
				<Button
					size="1"
					variant="soft"
					style={{ flexShrink: 0 }}
					onClick={handleScan}
				>
					<FolderOpenRegular />
					{t("workspace.selectFolder", "Select workspace folder…")}
				</Button>
			</Flex>
			<Flex direction="column" gap="2">
				{visible.length === 0 || !groups ? (
					<Text size="2" color="gray" align="center" my="4" as="div">
						{scanning
							? t("workspace.scanning", "Scanning…")
							: !groups
								? t("projectsDialog.loading", "Loading…")
								: projects.length > 0
									? t(
											"projectsDialog.noMatches",
											"No projects match your search",
										)
									: t(
											"workspace.empty",
											"No projects found. Select a workspace folder to scan.",
										)}
					</Text>
				) : (
					groups.map(({ entry: project, versions }) => (
						<Card
							key={project.dir}
							variant="surface"
							onClick={() => handleOpen(project.dir)}
							style={{ cursor: "pointer" }}
						>
							<Flex direction="column" gap="1" style={{ overflow: "hidden" }}>
								<Flex align="center" gap="2">
									<Text weight="bold" size="2" truncate>
										{project.name}
									</Text>
									{!project.hasManifest && (
										<Badge variant="soft">
											{t("workspace.importable", "Importable")}
										</Badge>
									)}
								</Flex>
								<Text size="1" color="gray" truncate>
									{project.dir}
								</Text>
								<Flex gap="2" align="center" mt="1" wrap="wrap">
									<Badge variant="soft">
										<Flex align="center" gap="1">
											<DocumentRegular fontSize={12} />
											{project.lyricFile ||
												t("projectBrowser.noLyric", "No lyrics")}
										</Flex>
									</Badge>
									<Badge variant="soft">
										<Flex align="center" gap="1">
											<MusicNote1Regular fontSize={12} />
											{project.audioFile ||
												t("projectBrowser.noAudio", "No audio")}
										</Flex>
									</Badge>
									<Flex gap="1" align="center">
										<ClockRegular fontSize={12} />
										<Text size="1" color="gray">
											<RelativeTime timestamp={project.updatedAt} />
										</Text>
									</Flex>
									<VersionsMenu versions={versions} onOpen={handleOpen} />
								</Flex>
							</Flex>
						</Card>
					))
				)}
			</Flex>
		</Flex>
	);
};
