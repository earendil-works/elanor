import type {Button as BaseButton} from '@base-ui/react/button';
import {CheckIcon} from '@earendil-works/elanor-icons-react/check';
import {ContentCopyIcon} from '@earendil-works/elanor-icons-react/content-copy';
import {ErrorIcon} from '@earendil-works/elanor-icons-react/error';
import {useEffect, useRef, useState, type ReactNode} from 'react';

import {announce} from '../announce/announce.ts';
import {Button} from '../button/button.tsx';
import {
  IconButton,
  type IconButtonDensity,
  type IconButtonProps,
} from '../icon-button/icon-button.tsx';
import {classes, mergeClassName} from '../utils/class-names.ts';
import {durationMs} from '../utils/css.ts';
import {useHydrating} from '../utils/use-hydrating.ts';

import styles from './copy-button.module.css';

export interface CopyButtonProps extends Omit<IconButtonProps, 'value' | 'semantic'> {
  /**
   * Text written to the clipboard, or a function that returns it when the button is pressed, for
   * values only known in the browser, such as an absolute URL.
   */
  readonly value: string | (() => string);
  /** Visible text after the icon. Without it, the button shows only the icon. */
  readonly children?: ReactNode;
  /** Defaults to "Copy" when the button shows only the icon. */
  readonly 'aria-label'?: string | undefined;
  /** Defaults to `compact` without text, `default` with it. */
  readonly density?: IconButtonDensity;
  /** Icon before copying, replaced by a check or an error icon. Defaults to the copy icon. */
  readonly icon?: ReactNode;
  /** Announced after a successful copy. */
  readonly copiedLabel?: string;
  /** Announced when copying fails. */
  readonly errorLabel?: string;
  /** Runs after the clipboard write succeeds. */
  readonly onCopySuccess?: () => void;
  /** Receives the error if reading `value` or writing to the clipboard fails. */
  readonly onCopyError?: (error: Error) => void;
  /** More `enhance` names for the button, space-separated; they run after the copy button's own. */
  readonly 'data-elanor'?: string;
  /**
   * A link the behavior copies as an absolute URL on static pages, for a `value` that is a function.
   */
  readonly 'data-elanor-copy-link'?: string;
}

type CopyState = 'idle' | 'copied' | 'error';

export function CopyButton({
  ref,
  value,
  icon = <ContentCopyIcon />,
  copiedLabel = 'Copied.',
  errorLabel = 'Could not copy. Try again or copy manually.',
  onCopySuccess,
  onCopyError,
  onClick,
  disabled,
  className,
  children,
  hierarchy = 'tertiary',
  'aria-label': ariaLabel,
  title,
  'data-elanor': pageBehaviors,
  'data-elanor-copy-link': copyLink,
  ...props
}: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Server-only, so the behavior stands down and client renders don't repeat the value in the DOM.
  const rendersContract = useHydrating();

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  function show(result: 'copied' | 'error', button: HTMLElement, duration: number): void {
    setState(result);
    announce(result === 'copied' ? copiedLabel : errorLabel, button);
    clearTimeout(resetTimer.current);
    // Errors stay until the next press, so they aren't missed.
    if (result === 'copied') resetTimer.current = setTimeout(() => setState('idle'), duration);
  }

  async function copy(button: HTMLElement): Promise<void> {
    const duration = durationMs(
      getComputedStyle(button).getPropertyValue('--semantic-duration-confirmation'),
    );
    try {
      await navigator.clipboard.writeText(typeof value === 'function' ? value() : value);
    } catch (error) {
      show('error', button, duration);
      onCopyError?.(error instanceof Error ? error : new Error(String(error)));
      return;
    }
    show('copied', button, duration);
    onCopySuccess?.();
  }

  const handleClick: NonNullable<IconButtonProps['onClick']> = (event) => {
    onClick?.(event);
    if (!event.defaultPrevented && !event.baseUIHandlerPrevented) void copy(event.currentTarget);
  };

  const iconOnly = children == null || typeof children === 'boolean' || children === '';
  const name = ariaLabel ?? (iconOnly ? 'Copy' : undefined);
  const hint = title ?? (iconOnly ? name : undefined);
  const feedback = state === 'copied' ? copiedLabel : state === 'error' ? errorLabel : '';
  const buttonProps = {
    ...props,
    ref,
    hierarchy,
    'aria-label': name,
    // Matches copy-button.behavior.ts: the result replaces an existing title but never adds one.
    title: hint ? feedback || hint : hint,
    disabled,
    className: mergeClassName<BaseButton.State>(styles.button, className),
    'data-copy-state': state,
    'data-elanor': classes(rendersContract && 'copy-button', pageBehaviors) || undefined,
    'data-elanor-copy-value': rendersContract && typeof value === 'string' ? value : undefined,
    'data-elanor-copy-link': rendersContract ? copyLink : undefined,
    'data-elanor-copied-label': rendersContract ? copiedLabel : undefined,
    'data-elanor-error-label': rendersContract ? errorLabel : undefined,
    onClick: handleClick,
  };
  const icons = (
    <>
      {icon}
      <CheckIcon className={styles.copiedIcon} />
      <ErrorIcon className={styles.errorIcon} />
    </>
  );

  return iconOnly ? (
    <IconButton {...buttonProps}>{icons}</IconButton>
  ) : (
    <Button {...buttonProps} iconStart={icons}>
      {children}
    </Button>
  );
}
