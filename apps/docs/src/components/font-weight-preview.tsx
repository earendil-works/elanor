import {
  SegmentedControl,
  SelectionControlAndLabel,
  Stack,
  Switch,
} from '@earendil-works/elanor-react';
import {useState} from 'react';

import {FontSpecimen} from './font-specimen.tsx';

interface FontWeightPreviewProps {
  /** The CSS `font-family` name. */
  readonly family: string;
  readonly sample: string;
  /** The weights to choose from. */
  readonly stops: readonly number[];
  /** The weight selected first, one of `stops`. */
  readonly regular: number;
  /** Whether the family has italic faces. */
  readonly italic: boolean;
}

/** A variable font's specimen at the weight, and style, the reader picks. The fonts page hydrates it. */
export function FontWeightPreview({
  family,
  sample,
  stops,
  regular,
  italic,
}: FontWeightPreviewProps): React.JSX.Element {
  const [weight, setWeight] = useState([String(regular)]);
  const [slanted, setSlanted] = useState(false);

  return (
    <Stack gap="small">
      <Stack direction="row" gap="large" align="center" wrap="wrap">
        <SegmentedControl.Root
          aria-label={`${family} weight`}
          value={weight}
          onValueChange={(next) => {
            if (next.length > 0) setWeight(next);
          }}
        >
          {stops.map((stop) => (
            <SegmentedControl.Item key={stop} value={String(stop)}>
              {stop}
            </SegmentedControl.Item>
          ))}
        </SegmentedControl.Root>
        {italic ? (
          <SelectionControlAndLabel
            control={
              <Switch.Root checked={slanted} onCheckedChange={setSlanted}>
                <Switch.Thumb />
              </Switch.Root>
            }
          >
            Italic
          </SelectionControlAndLabel>
        ) : null}
      </Stack>
      <FontSpecimen family={family} sample={sample} weight={Number(weight[0])} italic={slanted} />
    </Stack>
  );
}
