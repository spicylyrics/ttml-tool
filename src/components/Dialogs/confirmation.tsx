import { Button, Checkbox, Dialog, Flex, Text } from "@radix-ui/themes";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { confirmDialogAtom } from "$/states/dialogs";

export const ConfirmationDialog = () => {
	const [dialogState, setDialogState] = useAtom(confirmDialogAtom);
	const { t } = useTranslation();

	const handleConfirm = () => {
		dialogState.onConfirm?.(dialogState.checkbox?.checked ?? false);
		setDialogState({ ...dialogState, open: false });
	};

	const handleCancel = () => {
		dialogState.onCancel?.();
		setDialogState({ ...dialogState, open: false });
	};

	return (
		<Dialog.Root open={dialogState.open} onOpenChange={handleCancel}>
			<Dialog.Content>
				<Dialog.Title>{dialogState.title}</Dialog.Title>
				<Dialog.Description>{dialogState.description}</Dialog.Description>
				{dialogState.checkbox && (
					<Text as="label" size="2" mt="3">
						<Flex gap="2" align="center">
							<Checkbox
								checked={dialogState.checkbox.checked}
								onCheckedChange={(checked) =>
									setDialogState({
										...dialogState,
										checkbox: {
											label: dialogState.checkbox?.label ?? "",
											checked: checked === true,
										},
									})
								}
							/>
							{dialogState.checkbox.label}
						</Flex>
					</Text>
				)}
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
