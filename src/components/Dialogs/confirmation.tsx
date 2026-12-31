import { Button, Dialog, Flex } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { confirmDialogAtom } from "$/states/dialogs";

export const ConfirmationDialog = () => {
	const [dialogState, setDialogState] = useAtom(confirmDialogAtom);
	const { t } = useTranslation();

	// Closed before the callback runs, so a callback can open the next dialog.
	const handleConfirm = () => {
		setDialogState({ ...dialogState, open: false });
		dialogState.onConfirm?.();
	};

	const handleCancel = () => {
		setDialogState({ ...dialogState, open: false });
		dialogState.onCancel?.();
	};

	return (
		<Dialog.Root open={dialogState.open} onOpenChange={handleCancel}>
			<Dialog.Content>
				<Dialog.Title>{dialogState.title}</Dialog.Title>
				<Dialog.Description>{dialogState.description}</Dialog.Description>
				<Flex gap="3" mt="4" justify="end">
					<Button variant="soft" color="gray" onClick={handleCancel}>
						{dialogState.cancelText || t("confirmDialog.cancel", "取消")}
					</Button>
					<Button
						color={dialogState.destructive ? "red" : undefined}
						onClick={handleConfirm}
					>
						{dialogState.confirmText || t("confirmDialog.confirm", "确认")}
					</Button>
				</Flex>
			</Dialog.Content>
		</Dialog.Root>
	);
};
