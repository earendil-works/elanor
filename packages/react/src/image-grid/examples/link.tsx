import {ImageGrid} from '@earendil-works/elanor-react';

import {pictures} from './pictures.ts';

// Pictures with an `alt`, which names each link.
const shown = pictures.filter((picture) => picture.alt).slice(0, 2);

export default function ImageGridLink() {
  return (
    <ImageGrid.Root>
      {shown.map((picture) => (
        <ImageGrid.Item key={picture.id} render={<a href="#" />}>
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
