import {
  ArticleIcon,
  DownloadIcon,
  PictureAsPdfIcon,
  ReplyIcon,
} from '@earendil-works/elanor-icons-react';
import {FileCard, IconButton, Stack} from '@earendil-works/elanor-react';

import {ReleaseNotes} from './release-notes.tsx';

function Actions({name}: {readonly name: string}) {
  return (
    <FileCard.Actions>
      <IconButton density="default" hierarchy="tertiary" aria-label="Add to message">
        <ReplyIcon />
      </IconButton>
      <IconButton density="default" hierarchy="tertiary" aria-label={`Download ${name}`}>
        <DownloadIcon />
      </IconButton>
    </FileCard.Actions>
  );
}

export default function FileCardDemo() {
  return (
    <Stack gap="medium">
      <FileCard.Root>
        <FileCard.Icon>
          <PictureAsPdfIcon />
        </FileCard.Icon>
        <FileCard.Title render={<a href="#" />}>q3-report.pdf</FileCard.Title>
        <FileCard.Description>PDF · 1.2 MB</FileCard.Description>
        <Actions name="q3-report.pdf" />
      </FileCard.Root>
      <FileCard.Root>
        <FileCard.Icon>
          <ArticleIcon />
        </FileCard.Icon>
        <FileCard.Title render={<a href="#" />}>Release notes</FileCard.Title>
        <FileCard.Description>Markdown</FileCard.Description>
        <Actions name="Release notes" />
        <FileCard.Media>
          <ReleaseNotes />
        </FileCard.Media>
      </FileCard.Root>
    </Stack>
  );
}
