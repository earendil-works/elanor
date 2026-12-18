import {ImageGrid} from '@earendil-works/elanor-react';

// Demo only: invalid image data triggers an error. Use your picture's URL.
const broken = 'data:image/png;base64,AAAA';

export default function ImageGridStatus() {
  return (
    <ImageGrid.Root>
      {/* Demo only: use a button instead of a `div` if the thumbnail opens a picture. */}
      <ImageGrid.Item render={<div />}>
        {/* Demo only: hiding a lazy image keeps it loading. Omit the style for real pictures. */}
        <ImageGrid.Image
          src="/pictures/on-its-way.png"
          width={1600}
          height={1000}
          alt="The test run"
          loading="lazy"
          style={{display: 'none'}}
        />
      </ImageGrid.Item>
      <ImageGrid.Item render={<div />}>
        <ImageGrid.Image src={broken} width={1600} height={1000} alt="The build log" />
      </ImageGrid.Item>
    </ImageGrid.Root>
  );
}
