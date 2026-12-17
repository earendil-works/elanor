import {mergeProps} from '@base-ui/react/merge-props';
import {useRender} from '@base-ui/react/use-render';
import {AddIcon} from '@earendil-works/elanor-icons-react/add';
import {ArrowUpwardIcon} from '@earendil-works/elanor-icons-react/arrow-upward';
import {StopIcon} from '@earendil-works/elanor-icons-react/stop';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';

import {IconButton, type IconButtonProps} from '../icon-button/icon-button.tsx';
import {useFieldRootContext} from '../utils/base-ui-internals.ts';
import {fieldValidityMapping} from '../utils/field-validity.ts';
import {useMergedRef} from '../utils/refs.ts';
import {useTouchPress} from '../utils/use-touch-press.ts';
import {
  useComposerMeta,
  useComposerSettings,
  useComposerState,
  type ComposerState,
} from './context.ts';
import type {EditorBinding} from './editor/editor.ts';

import styles from './composer.module.css';

export interface ComposerPanelProps extends useRender.ComponentProps<'div', ComposerState> {}

/**
 * Stacks `Composer.Header`, `Composer.InputGroup`, and `Composer.Footer` in a full-width `div`,
 * including in flex and grid layouts. Pass `render={<form />}` to route form submission to
 * `Composer.Root`'s `onSubmit`.
 *
 * Use `@container composer (…)` for size queries. The frame aligns with its container by default.
 * To align the text instead, set `--composer-hang: var(--composer-text-inset)` on the panel itself
 * with `className`. A wrapper can't read the inset. `--composer-footer-inset` controls the footer
 * text inset. The panel exposes `data-empty`, `data-disabled`, and `data-readonly`.
 */
export function ComposerPanel({ref, render, ...props}: ComposerPanelProps) {
  const meta = useComposerMeta('Composer.Panel');
  const state = useComposerState('Composer.Panel');
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    // Spread: `useRender` takes a record, which an interface isn't.
    state: {...state},
    props: mergeProps<'div'>(
      {
        className: styles.panel,
        // Without `onSubmit`, the form submits as forms do.
        onSubmit: (event) => {
          if (!meta.takesSubmit()) return;
          event.preventDefault();
          meta.actions.submit(event.nativeEvent);
        },
      },
      props,
    ),
  });
}

export interface ComposerHeaderProps extends useRender.ComponentProps<'div'> {}

/**
 * Stacks notices, errors, or a reply preview above the input group with a gap between children.
 * Follows the frame's width and position, not the text inset.
 */
export function ComposerHeader({ref, render, ...props}: ComposerHeaderProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.header}, props),
  });
}

// A read-only prompt isn't editable but is still text to select and focus; a disabled one isn't.
const TEXT_ENTRY = [
  'textarea',
  'input',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  '[role="textbox"][aria-readonly="true"]',
].join(', ');

/**
 * Keeps the focus where it is for a press on anything in the input group but its text. On a phone
 * the press would otherwise take the focus from the text, close the keyboard and move the page
 * under the finger, so a tap on Send only closed the keyboard. The click still happens. Runs on
 * mousedown, which browsers also fire after a tap and whose default moves the focus. Not on
 * pointerdown: cancelling that suppresses the mouse events a Dropdown's trigger opens on.
 */
function keepFocus(event: MouseEvent<HTMLDivElement>): void {
  // SAFETY: mouse events target elements, never text nodes.
  const target = event.target as Element;
  // A press in a popup that a control opened bubbles here through React, but isn't in the group.
  if (!event.currentTarget.contains(target) || target.closest(TEXT_ENTRY)) {
    return;
  }
  event.preventDefault();
}

export interface ComposerInputGroupState extends ComposerState {
  /** Validity of the enclosing `Field.Root`, or `null` before validation. */
  readonly valid: boolean | null;
  /** Whether a file drag over the input group can trigger `onAttach`. */
  readonly dragOver: boolean;
  /** A finger touches or just tapped the group outside its buttons while the prompt lacks focus. */
  readonly touchPressed: boolean;
}

/**
 * How long (ms) a file drag shows without a `dragover`, which browsers repeat while the pointer is
 * over the input group, also at rest: it ends a drag that left without a `dragleave`, as after
 * Escape.
 */
const DRAG_OVER_TIMEOUT_MS = 1000;

function useFileDrag(editor: EditorBinding) {
  const [dragOver, setDragOver] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (!dragOver) return undefined;
    // A drag from the page cancelled over the input group ends with `dragend`.
    const attachment = new AbortController();
    window.addEventListener('dragend', () => setDragOver(false), {
      capture: true,
      signal: attachment.signal,
    });
    return () => {
      clearTimeout(timer.current);
      attachment.abort();
    };
  }, [dragOver]);
  const ref = useCallback(
    (group: HTMLElement | null) => {
      if (!group) return undefined;
      // Taking the drag hides the browser's drop caret under the pointer, which would show the
      // wrong place: files go in at the caret. `copy`: files are copied in, not moved.
      const onDragOver = (event: DragEvent) => {
        if (!editor.takesFiles(event)) return;
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        setDragOver(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDragOver(false), DRAG_OVER_TIMEOUT_MS);
      };
      // Moving onto a child also fires `dragleave`; only a point outside the group ends the drag.
      const onDragLeave = (event: DragEvent) => {
        const box = group.getBoundingClientRect();
        const {clientX: x, clientY: y} = event;
        if (x <= box.left || x >= box.right || y <= box.top || y >= box.bottom) setDragOver(false);
      };
      // Captured: React hands a drop on a chip, rendered through Root's portal, to the page's
      // handlers before it bubbles here. `preventDefault` tells the page's drop zones it's taken.
      const onDrop = (event: DragEvent) => {
        setDragOver(false);
        if (!event.defaultPrevented && editor.dropFiles(event)) event.preventDefault();
      };
      const attachment = new AbortController();
      const {signal} = attachment;
      group.addEventListener('dragover', onDragOver, {signal});
      group.addEventListener('dragleave', onDragLeave, {signal});
      group.addEventListener('drop', onDrop, {capture: true, signal});
      return () => attachment.abort();
    },
    [editor],
  );
  return {dragOver, ref};
}

const inputGroupStateMapping = {
  ...fieldValidityMapping,
  dragOver: (dragOver: boolean) => (dragOver ? {'data-drag-over': ''} : null),
  touchPressed: (touchPressed: boolean) => (touchPressed ? {'data-pressed': ''} : null),
};

export interface ComposerInputGroupProps extends useRender.ComponentProps<
  'div',
  ComposerInputGroupState
> {}

/**
 * Frames `Composer.Prompt` and `Composer.Controls`. Presses outside the text keep focus in place so
 * the phone keyboard stays open. This doesn't affect popups. File drops anywhere in the group go to
 * `onAttach` at the caret.
 *
 * Exposes `data-empty`, `data-disabled`, and `data-readonly`. On touch devices, `data-pressed`
 * expands each side by `semantic.dimension.travel.press` except on buttons or while the prompt has
 * focus. Style `data-drag-over` for file drags and `data-valid` or `data-invalid` inside
 * `Field.Root` yourself.
 */
export function ComposerInputGroup({ref, render, ...props}: ComposerInputGroupProps) {
  const state = useComposerState('Composer.InputGroup');
  const {valid} = useFieldRootContext().state;
  const {editor} = useComposerMeta('Composer.InputGroup');
  const fileDrag = useFileDrag(editor);
  const touchPress = useTouchPress({fill: 'root'});
  return useRender({
    defaultTagName: 'div',
    render,
    ref: ref ? [ref, fileDrag.ref] : fileDrag.ref,
    state: {...state, valid, dragOver: fileDrag.dragOver, touchPressed: touchPress.touchPressed},
    stateAttributesMapping: inputGroupStateMapping,
    props: mergeProps<'div'>(
      {
        className: styles.inputGroup,
        onPointerDown: touchPress.onPointerDown,
        onMouseDown: keepFocus,
      },
      props,
    ),
  });
}

export interface ComposerControlsProps extends useRender.ComponentProps<'div'> {}

/** Groups controls in DOM order. Use `render` to supply a layout such as `Stack`. */
export function ComposerControls({ref, render, ...props}: ComposerControlsProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.controls}, props),
  });
}

export interface ComposerFooterProps extends useRender.ComponentProps<'div'> {}

/**
 * Places controls and figures below the input group without setting a text style. The default
 * `--composer-footer-inset` of 2px suits ghost controls. If the panel hangs by the text inset, the
 * outer control labels align with the prompt text. Children shrink and truncate in narrow layouts.
 * Set `flex: none` on children that must stay whole.
 */
export function ComposerFooter({ref, render, ...props}: ComposerFooterProps) {
  return useRender({
    defaultTagName: 'div',
    render,
    ref,
    props: mergeProps<'div'>({className: styles.footer}, props),
  });
}

export interface ComposerAttachProps extends Omit<IconButtonProps, 'density'> {
  /** File types to offer in the picker. Doesn't restrict pastes or drops. */
  readonly accept?: string | undefined;
  /** Allow multiple files in the picker. Defaults to `true`. */
  readonly multiple?: boolean | undefined;
  /** The camera to take a photo or video with on phones, as a file input's `capture`. */
  readonly capture?: boolean | 'user' | 'environment' | undefined;
  /** The icon. Defaults to a plus. */
  readonly children?: ReactNode;
}

/**
 * Opens the file picker and calls `Composer.Root`'s `onAttach` with reason `picker`. This
 * `IconButton` defaults to the label "Attach files" and uses `density="default"`. A disabled or
 * read-only composer disables it.
 */
export function ComposerAttach({
  accept,
  multiple = true,
  capture,
  disabled = false,
  onClick,
  children = <AddIcon />,
  ...props
}: ComposerAttachProps) {
  const meta = useComposerMeta('Composer.Attach');
  const settings = useComposerSettings('Composer.Attach');
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        multiple={multiple}
        capture={capture}
        onChange={(event: ChangeEvent<HTMLInputElement>) => {
          const files = [...(event.currentTarget.files ?? [])];
          // Picking the same file again is a change again.
          event.currentTarget.value = '';
          if (files.length) meta.pick(files, event.nativeEvent);
        }}
      />
      <IconButton
        aria-label="Attach files"
        {...props}
        density="default"
        disabled={disabled || settings.disabled || settings.readOnly}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) input.current?.click();
        }}
      >
        {children}
      </IconButton>
    </>
  );
}

export interface ComposerSubmitProps extends Omit<
  IconButtonProps,
  'density' | 'hierarchy' | 'semantic' | 'type'
> {
  /** The icon. Defaults to an upward arrow. */
  readonly children?: ReactNode;
}

/**
 * Submits the form or, outside a form, calls `Composer.Root`'s `onSubmit` with the click. This
 * tertiary `IconButton` uses `semantic="information"`, `density="default"`, and the label "Send". A
 * disabled or read-only composer disables it. Disabling only this button doesn't block the keyboard
 * shortcut.
 */
export function ComposerSubmit({
  ref,
  disabled = false,
  onClick,
  children = <ArrowUpwardIcon />,
  ...props
}: ComposerSubmitProps) {
  const meta = useComposerMeta('Composer.Submit');
  const settings = useComposerSettings('Composer.Submit');
  const handOff = useMergedRef(ref, meta.handOff);
  return (
    <IconButton
      aria-label="Send"
      {...props}
      ref={handOff}
      type="submit"
      density="default"
      hierarchy="tertiary"
      semantic="information"
      disabled={disabled || settings.disabled || settings.readOnly}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        // The form validates and submits after the click.
        if (event.currentTarget.form) meta.fillFormValue();
        else meta.actions.submit(event.nativeEvent);
      }}
    >
      {children}
    </IconButton>
  );
}

export interface ComposerStopProps extends Omit<IconButtonProps, 'density' | 'hierarchy'> {
  /** The icon. Defaults to a square. */
  readonly children?: ReactNode;
}

/**
 * Stop the reply in `onClick`. This primary `IconButton` uses `density="default"` and the label
 * "Stop". Render it inside `Composer.Root`. When switching between `Composer.Stop` and
 * `Composer.Submit`, give them distinct keys. The new button takes focus if the previous one had
 * it.
 */
export function ComposerStop({ref, children = <StopIcon />, ...props}: ComposerStopProps) {
  const meta = useComposerMeta('Composer.Stop');
  const handOff = useMergedRef(ref, meta.handOff);
  return (
    <IconButton aria-label="Stop" {...props} ref={handOff} density="default" hierarchy="primary">
      {children}
    </IconButton>
  );
}
