import {
  CodeSnippet,
  Heading,
  HighlightedCode,
  InlineCode,
  KeyValue,
  Link,
  Text,
  type HighlightedLines,
} from '@earendil-works/elanor-react';
import {Fragment, type ReactElement, type ReactNode} from 'react';

import type {FontFace, FontFamily, FontsPage} from '../lib/fonts.ts';
import {FontSpecimen} from './font-specimen.tsx';
import {StaticCopyButton} from './static-copy-button.tsx';

import styles from './fonts-overview.module.css';

interface FontsUseProps {
  readonly page: FontsPage;
  /** `fontsUsage`, highlighted. */
  readonly usageLines: HighlightedLines;
}

export const fontsUsage = `@import '@earendil-works/elanor-fonts/niphra-serif.css';
@import '@earendil-works/elanor-fonts/niphra-sans.css';
@import '@earendil-works/elanor-fonts/niphra-mono.css';`;

/** Its children, separated by commas. */
function CommaList({children}: {readonly children: readonly ReactElement[]}): React.JSX.Element {
  return (
    <>
      {children.map((child, index) => (
        <Fragment key={child.key ?? index}>
          {index > 0 ? ', ' : null}
          {child}
        </Fragment>
      ))}
    </>
  );
}

function Fact({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}): React.JSX.Element {
  return (
    <>
      <KeyValue.Key>{label}</KeyValue.Key>
      <KeyValue.Value>{children}</KeyValue.Value>
    </>
  );
}

/** The specimen of static fonts: the sample once per face. */
export function FontFaces({
  family,
  faces,
}: {
  readonly family: FontFamily;
  readonly faces: readonly FontFace[];
}): React.JSX.Element {
  return (
    <FontSpecimen family={family.name} sample={family.sample}>
      <dl className={styles.faces}>
        {faces.map((face) => (
          <div key={face.label} className={styles.face}>
            <dt>{face.label}</dt>
            <dd style={{fontWeight: face.weight, fontStyle: face.style}}>{family.sample}</dd>
          </div>
        ))}
      </dl>
    </FontSpecimen>
  );
}

/** A family's section: its name, role, the specimen as `children`, and its facts. */
export function FontFamilySection({
  family,
  children,
}: {
  readonly family: FontFamily;
  readonly children: ReactNode;
}): React.JSX.Element {
  return (
    <section className={styles.section} aria-labelledby={family.id}>
      <Heading level={2} size={4} id={family.id}>
        {family.name}
      </Heading>
      <Text>{family.role}</Text>
      {children}
      <KeyValue.Grid className={styles.facts}>
        <Fact label="CSS family">
          <InlineCode>{family.name}</InlineCode>
        </Fact>
        <Fact label="Stylesheet">
          <InlineCode>{family.stylesheet}</InlineCode>
        </Fact>
        <Fact label="Weights">{family.weights}</Fact>
        <Fact label="Styles">{family.styles}</Fact>
        <Fact label="Files">{family.files}</Fact>
        {family.usage.map((usage) => (
          <Fact key={usage.brand} label={`${usage.label} tokens`}>
            <span className={styles.usage}>
              {usage.styles.length > 0 ? (
                <span>
                  <CommaList>
                    {usage.styles.map((link) => (
                      <Link key={link.href} href={link.href}>
                        {link.label}
                      </Link>
                    ))}
                  </CommaList>
                </span>
              ) : null}
              {usage.tokens.length > 0 ? (
                <span>
                  <CommaList>
                    {usage.tokens.map((link) => (
                      <Link key={link.href} href={link.href}>
                        <code className={styles.code}>{link.label}</code>
                      </Link>
                    ))}
                  </CommaList>
                </span>
              ) : null}
            </span>
          </Fact>
        ))}
        <Fact label="License">
          SIL OFL 1.1 (
          <CommaList>
            {family.licenses.map((license) => (
              <Link key={license.href} href={license.href}>
                {license.label}
              </Link>
            ))}
          </CommaList>
          )
        </Fact>
      </KeyValue.Grid>
    </section>
  );
}

/** Static HTML; `scripts/copy-buttons.ts` handles the copy button. */
export function FontsUse({page, usageLines}: FontsUseProps): React.JSX.Element {
  return (
    <section className={styles.use} aria-labelledby="use">
      <Heading level={2} size={4} id="use">
        Use
      </Heading>
      <Text>Import the fonts your brand uses, once, in your app's entry module.</Text>
      <CodeSnippet
        id="font-usage"
        actions={
          <StaticCopyButton
            value={fontsUsage}
            aria-label="Copy the example"
            aria-describedby="font-usage"
          />
        }
      >
        <HighlightedCode lines={usageLines} />
      </CodeSnippet>
      <Text>
        Lefos: import <InlineCode>departure-mono.css</InlineCode> instead of{' '}
        <InlineCode>niphra-mono.css</InlineCode>.
      </Text>
      {page.missing.map((font) => (
        <Text key={font.cssVariable}>
          <InlineCode>{font.cssVariable}</InlineCode> names {font.name}, which is not included.
        </Text>
      ))}
    </section>
  );
}
