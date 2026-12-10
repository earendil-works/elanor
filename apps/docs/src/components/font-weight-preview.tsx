import {
  SegmentedControl,
  SelectionControlAndLabel,
  Stack,
  Switch,
} from '@earendil-works/elanor-react';
import {useState} from 'react';

import type {VariableFontSpecimen} from '../lib/fonts.ts';
import {FontSpecimen} from './font-specimen.tsx';

interface FontWeightPreviewProps {
  /** The CSS `font-family` name. */
  readonly family: string;
  readonly sample: string;
  readonly specimen: VariableFontSpecimen;
}

/** A variable font's specimen at the weight and style the reader picks; the fonts page hydrates it in view. */
export function FontWeightPreview({
  family,
  sample,
  specimen,
}: FontWeightPreviewProps): React.JSX.Element {
  const [weight, setWeight] = useState([String(specimen.regular)]);
  const [slanted, setSlanted] = useState(false);

  return (
    <Stack gap="small" align="stretch">
      <Stack direction="row" gap="large" align="center" wrap="wrap">
        <SegmentedControl.Root
          aria-label={`${family} weight`}
          value={weight}
          onValueChange={(next) => {
            if (next.length > 0) setWeight(next);
          }}
        >
          {specimen.stops.map((stop) => (
            <SegmentedControl.Item key={stop} value={String(stop)}>
              {stop}
            </SegmentedControl.Item>
          ))}
        </SegmentedControl.Root>
        {specimen.italic ? (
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
