import {Grid, ImageGrid, Text} from '@earendil-works/elanor-react';

import {ridge, tall, wide} from './hero/pictures.ts';

import styles from './image-grid.module.css';

const captioned = [
  {picture: ridge, caption: 'Its own shape, 16:10'},
  {picture: tall, caption: 'Very tall, 9:16, cut to 4:5'},
  {picture: wide, caption: 'Very wide, 4:1, kept 96px tall'},
];

export default function ImageGridOnePicture() {
  return (
    <Grid.Root>
      {captioned.map(({picture, caption}) => (
        <Grid.Item
          key={picture.id}
          span={{base: 'full', xSmall: 4}}
          render={<figure className={styles.figure} />}
        >
          <ImageGrid.Root>
            {/* Demo only: nothing to press, so the Item is a `div`. Yours open the picture. */}
            <ImageGrid.Item render={<div />}>
              <ImageGrid.Image
                src={picture.src}
                width={picture.width}
                height={picture.height}
                alt={picture.alt}
              />
            </ImageGrid.Item>
          </ImageGrid.Root>
          <Text render={<figcaption className={styles.caption} />}>{caption}</Text>
        </Grid.Item>
      ))}
    </Grid.Root>
  );
}
