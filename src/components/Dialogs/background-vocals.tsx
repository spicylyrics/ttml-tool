import { Button, Dialog, Flex, Text } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { allowConsecutiveBackgroundLinesAtom } from "$/modules/settings/states";
import {
	type BackgroundVocalsChoice,
	backgroundVocalsDialogAtom,
} from "$/states/dialogs";

/**
 * Asks whether imported background lines that open the song or follow one
 * another become duet lines or stay background, which needs a setting.
 */
export const BackgroundVocalsDialog = () => {
	const [{ open, onPick }, setState] = useAtom(backgroundVocalsDialogAtom);
	const [allowed, setAllowed] = useAtom(allowConsecutiveBackgroundLinesAtom);
	const { t } = useTranslation();
	const pick = (choice: BackgroundVocalsChoice | null) => {
		setState({ open: false });
		onPick?.(choice);
	};

	return (
		<Dialog.Root open={open} onOpenChange={(next) => !next && pick(null)}>
			<Dialog.Content maxWidth="460px">
				<Dialog.Title>
					{t(
						"dialog.backgroundVocals.title",
						"What should these background vocals become?",
					)}
				</Dialog.Title>
				<Dialog.Description size="2" color="gray">
					{t(
						"dialog.backgroundVocals.description",
						"Some of them start the song or come one after another, without a main line of their own.",
					)}
				</Dialog.Description>
				<Flex direction="column" gap="2" mt="4">
					<Button
						size="3"
						variant="surface"
						color="gray"
						onClick={() => pick("duet")}
					>
						{t("dialog.backgroundVocals.duet", "Duet lyrics")}
					</Button>
					<Button
						size="3"
						variant="surface"
						color="gray"
						disabled={!allowed}
						onClick={() => pick("background")}
					>
						{t("dialog.backgroundVocals.background", "Background lyrics")}
					</Button>
					{!allowed && (
						<Flex align="center" justify="between" gap="3">
							<Text size="1" color="gray">
								{t(
									"dialog.backgroundVocals.needsSetting",
									'Background lyrics need "{setting}" turned on.',
									{
										setting: t(
											"settings.common.allowConsecutiveBackgroundLines",
											"Allow consecutive and standalone background vocals",
										),
									},
								)}
							</Text>
							<Button
								size="1"
								variant="soft"
								style={{ flexShrink: 0 }}
								onClick={() => setAllowed(true)}
							>
								{t("dialog.backgroundVocals.enable", "Turn on")}
							</Button>
						</Flex>
					)}
				</Flex>
				<Flex mt="4" justify="end">
					<Button variant="soft" color="gray" onClick={() => pick(null)}>
						{t("common.cancel", "Cancel")}
					</Button>
				</Flex>
			</Dialog.Content>
		</Dialog.Root>
	);
};
