import {ImageGrid, ImageViewer} from '@earendil-works/elanor-react';

import {ridge} from './hero/pictures.ts';

const viewer = ImageViewer.createHandle();

// Demo only: the thumbnail loads, the picture can't be decoded. Yours fail when their URL does.
const pictures = [{...ridge, src: 'data:image/png;base64,AAAA'}];

export default function ImageViewerFailed() {
  return (
    <>
      <ImageGrid.Root>
        <ImageGrid.Item
          aria-label="Open the ridge at sunrise"
          render={<ImageViewer.Trigger handle={viewer} pictures={pictures} index={0} />}
        >
          <ImageGrid.Image src={ridge.src} width={ridge.width} height={ridge.height} alt="" />
        </ImageGrid.Item>
      </ImageGrid.Root>
      <ImageViewer.Root handle={viewer}>
        <ImageViewer.Popup>
          <ImageViewer.Picture />
          <ImageViewer.Close />
        </ImageViewer.Popup>
      </ImageViewer.Root>
    </>
  );
}
