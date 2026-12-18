import type {ReactNode} from 'react';

import styles from './font-specimen.module.css';

const glyphs = [
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  'abcdefghijklmnopqrstuvwxyz',
  '0123456789 &@#%?!(){}[]',
];

interface FontSpecimenProps {
  /** The CSS `font-family` name. */
  readonly family: string;
  readonly sample: string;
  /** Without one, the sample uses the prose weight. */
  readonly weight?: number | undefined;
  readonly italic?: boolean | undefined;
  /** More specimen text after the sample and glyphs. */
  readonly children?: ReactNode;
}

/** A family's sample and glyphs, in a box set in the family. */
export function FontSpecimen({
  family,
  sample,
  weight,
  italic,
  children,
}: FontSpecimenProps): React.JSX.Element {
  return (
    <div
      className={styles.specimen}
      style={{
        fontFamily: `"${family}"`,
        fontWeight: weight,
        fontStyle: italic ? 'italic' : undefined,
      }}
    >
      <p className={styles.sample}>{sample}</p>
      <p className={styles.glyphs}>
        {glyphs.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
      {children}
    </div>
  );
}
