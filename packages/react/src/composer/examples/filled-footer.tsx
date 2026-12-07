import {Composer, Dropdown, Meter, Stack, type ComposerValue} from '@earendil-works/elanor-react';

import styles from './composer.module.css';

const toText = (value: ComposerValue) => Composer.valueToText(value, (chip) => chip.label);

const models = [
  {value: 'large', label: 'Large model'},
  {value: 'fast', label: 'Fast model'},
];

const levels = [
  {value: 'low', label: 'Low'},
  {value: 'high', label: 'High'},
];

export default function ComposerFilledFooter() {
  return (
    <Composer.Root toText={toText}>
      <Composer.Panel className={styles.filledControls}>
        <Composer.InputGroup>
          <Composer.Prompt aria-label="Message" placeholder="Write a message…" />
          <Composer.Controls className={styles.end}>
            <Composer.Submit />
          </Composer.Controls>
        </Composer.InputGroup>
        <Composer.Footer>
          <Dropdown.Root items={models} defaultValue="fast">
            <Dropdown.Trigger density="compact" aria-label="Model">
              <Dropdown.Value />
              <Dropdown.Icon />
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Positioner>
                <Dropdown.Popup>
                  <Dropdown.List>
                    {models.map((model) => (
                      <Dropdown.Item key={model.value} value={model.value}>
                        <Dropdown.ItemText>{model.label}</Dropdown.ItemText>
                        <Dropdown.ItemIndicator />
                      </Dropdown.Item>
                    ))}
                  </Dropdown.List>
                </Dropdown.Popup>
              </Dropdown.Positioner>
            </Dropdown.Portal>
          </Dropdown.Root>
          <Dropdown.Root items={levels} defaultValue="high">
            <Dropdown.Trigger density="compact" aria-label="Thinking">
              <Dropdown.Value />
              <Dropdown.Icon />
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Positioner>
                <Dropdown.Popup>
                  <Dropdown.List>
                    {levels.map((level) => (
                      <Dropdown.Item key={level.value} value={level.value}>
                        <Dropdown.ItemText>{level.label}</Dropdown.ItemText>
                        <Dropdown.ItemIndicator />
                      </Dropdown.Item>
                    ))}
                  </Dropdown.List>
                </Dropdown.Popup>
              </Dropdown.Positioner>
            </Dropdown.Portal>
          </Dropdown.Root>
          <Stack direction="row" gap="medium" className={styles.figures}>
            <Meter.Root value={42} aria-label="Context used" className={styles.meter}>
              <Meter.Track className={styles.track}>
                <Meter.Indicator className={styles.indicator} />
              </Meter.Track>
              <Meter.Value className={styles.meterValue} />
            </Meter.Root>
            <span>CH 97%</span>
            <span>$0.84</span>
          </Stack>
        </Composer.Footer>
      </Composer.Panel>
    </Composer.Root>
  );
}
