import {ImageGrid, Stack} from '@earendil-works/elanor-react';

import {ridge, tall, wide, type Picture} from './hero/pictures.ts';

// Demo only: nothing to press, so each Item is a `div`. Yours are buttons that open the picture.
function Single({picture}: {readonly picture: Picture}) {
  return (
    <ImageGrid.Root>
      <ImageGrid.Item render={<div />}>
        <ImageGrid.Image
          src={picture.src}
          width={picture.width}
          height={picture.height}
          alt={picture.alt}
        />
      </ImageGrid.Item>
    </ImageGrid.Root>
  );
}

export default function ImageGridOnePicture() {
  return (
    <Stack direction="row" align="start" wrap="wrap">
      <Single picture={ridge} />
      <Single picture={tall} />
      <Single picture={wide} />
    </Stack>
  );
}
