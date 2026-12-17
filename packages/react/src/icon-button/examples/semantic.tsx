import {ArrowUpwardIcon, CheckIcon, DeleteIcon} from '@earendil-works/elanor-icons-react';
import {IconButton, Stack} from '@earendil-works/elanor-react';

export default function IconButtonSemantic() {
  return (
    <Stack direction="row" align="center" gap="small">
      <IconButton density="default" semantic="information" aria-label="Send">
        <ArrowUpwardIcon />
      </IconButton>
      <IconButton density="default" semantic="negative" aria-label="Delete project">
        <DeleteIcon />
      </IconButton>
      <IconButton density="default" semantic="positive" aria-label="Approve request">
        <CheckIcon />
      </IconButton>
    </Stack>
  );
}
