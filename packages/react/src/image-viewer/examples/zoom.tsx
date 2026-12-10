import {ImageGrid, ImageViewer} from '@earendil-works/elanor-react';

import {ridge} from './hero/pictures.ts';

const viewer = ImageViewer.createHandle();

const pictures = [ridge];

export default function ImageViewerZoom() {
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
        <ImageViewer.Popup zoom={{}}>
          <ImageViewer.Picture />
          <ImageViewer.Actions>
            <ImageViewer.Download />
          </ImageViewer.Actions>
          <ImageViewer.Close />
          <ImageViewer.Zoom>
            <ImageViewer.ZoomOut />
            <ImageViewer.ZoomLevel />
            <ImageViewer.ZoomIn />
            <ImageViewer.ZoomReset />
          </ImageViewer.Zoom>
        </ImageViewer.Popup>
      </ImageViewer.Root>
    </>
  );
}
