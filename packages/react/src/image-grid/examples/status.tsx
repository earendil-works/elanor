import {ImageGrid} from '@earendil-works/elanor-react';

// Demo only: a picture that can't be decoded. Yours fail when their URL does.
const broken = 'data:image/png;base64,AAAA';

export default function ImageGridStatus() {
  return (
    <ImageGrid.Root>
      {/* Demo only: nothing to press, so each Item is a `div`. Yours are buttons, also when failed. */}
      <ImageGrid.Item render={<div />}>
        {/* Demo only: a lazy picture that isn't displayed never loads, so the cell keeps loading. Yours load from their URL. */}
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
