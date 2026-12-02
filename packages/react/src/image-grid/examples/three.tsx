import {ImageGrid} from '@earendil-works/elanor-react';

import {pictures} from './pictures.ts';

export default function ImageGridThree() {
  return (
    <ImageGrid.Root>
      {pictures.slice(0, 3).map((picture) => (
        // Demo only: nothing to press, so each Item is a `div`. Yours are buttons that open it.
        <ImageGrid.Item key={picture.id} render={<div />}>
          <ImageGrid.Image
            src={picture.src}
            width={picture.width}
            height={picture.height}
            alt={picture.alt}
          />
        </ImageGrid.Item>
      ))}
    </ImageGrid.Root>
  );
}
