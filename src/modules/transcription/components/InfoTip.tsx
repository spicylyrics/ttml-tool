import { InfoRegular } from "@fluentui/react-icons";
import { IconButton, Tooltip } from "@radix-ui/themes";

/** A small ? that holds a sentence of explanation, so it shows once, on demand. */
export function InfoTip({ text }: { text: string }) {
	return (
		<Tooltip content={text} maxWidth="260px">
			<IconButton
				size="1"
				variant="ghost"
				color="gray"
				radius="full"
				aria-label={text}
			>
				<InfoRegular />
			</IconButton>
		</Tooltip>
	);
}
