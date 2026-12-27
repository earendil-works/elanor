import {
  memo,
  use,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import {createPortal} from 'react-dom';

import {ChipHostContext, type ChipHostContextValue} from '../chip/chip-host-context.ts';
import * as Chip from '../chip/index.ts';
import {useFieldRootContext} from '../utils/base-ui-internals.ts';
import {DisabledContext} from '../utils/disabled-context.ts';
import {
  ComposerMetaContext,
  ComposerSettingsContext,
  ComposerStateContext,
  ComposerTextContext,
  createPromptPopupStore,
  type ComposerMeta,
  type ComposerSettings,
  type ComposerState,
} from './context.ts';
import {
  Editor,
  type ComposerActions,
  type ComposerAttachDetails,
  type ComposerChangeDetails,
  type ComposerChipDeletion,
  type ComposerPasteDetails,
  type ComposerSubmitDetails,
  type ComposerSubmitShortcut,
  type EditorOptions,
} from './editor/editor.ts';
import {valueLength, type ComposerChip, type ComposerValue} from './editor/model.ts';

const NO_VALUE: ComposerValue<never> = [];
/** How soon (ms) after Submit or Stop let go of the focus the other takes it up. */
const HAND_OFF_MS = 500;
const noDescription = (): string => '';

export interface ComposerRootProps<T extends ComposerChip = ComposerChip> {
  /** Controlled text and chips in order. Update this value in `onValueChange`. */
  readonly value?: ComposerValue<T> | undefined;
  /** Initial uncontrolled value and the value to restore on form reset. Defaults to `[]`. */
  readonly defaultValue?: ComposerValue<T> | undefined;
  /** Runs on every edit. Call `details.cancel()` to keep the previous value. */
  readonly onValueChange?:
    | ((value: ComposerValue<T>, details: ComposerChangeDetails<T>) => void)
    | undefined;
  /** Converts the value to text for copying, form submission, and `revert` chips. */
  readonly toText: (value: ComposerValue<T>) => string;
  /** Renders chip content. Defaults to `chip.label` in a soft, compact `Chip.Root`. */
  readonly renderChip?: ((chip: T) => ReactNode) | undefined;
  /**
   * How Backspace and Delete handle adjacent chips. Defaults to `whole`. Pass a function to choose
   * per chip.
   */
  readonly chipDeletion?: ComposerChipDeletion | ((chip: T) => ComposerChipDeletion) | undefined;
  /**
   * By default, an arrow key or press selects a chip. Set to `false` per chip or for all chips to
   * skip over them with arrows and place the caret on the nearer side on press. Backspace and
   * Delete then remove `select` chips immediately.
   */
  readonly chipSelectable?: boolean | ((chip: T) => boolean) | undefined;
  /** Whether a mouse or pen can start a drag on a chip. Defaults to `true`. */
  readonly chipDraggable?: boolean | ((chip: T) => boolean) | undefined;
  /** Describes the chip to screen readers on placement or selection, for example "file". */
  readonly getChipDescription?: ((chip: T) => string) | undefined;
  /** Announced when chips are removed. Defaults to "Removed {label}". */
  readonly getChipRemovedMessage?: ((chip: T) => string) | undefined;
  /** Announces chip selection by arrow, press, Backspace, or Delete. Include the removal key. */
  readonly getChipSelectedMessage?: ((chip: T, key: 'Backspace' | 'Delete') => string) | undefined;
  /** Identifies a draft's undo history. Use a distinct key for each draft. */
  readonly historyKey?: string | undefined;
  /**
   * Handles the shortcut, `Composer.Submit` outside a form, the panel's form submission, and
   * `submit()`. Check for empty messages yourself. Never runs while disabled or read-only.
   */
  readonly onSubmit?:
    | ((value: ComposerValue<T>, details: ComposerSubmitDetails) => void)
    | undefined;
  /**
   * Defaults to `enter` for Enter or Alt+Enter. Use `mod-enter` to require Cmd or Ctrl. For other
   * keys, pass a function that returns `true` when a native key press submits. `onSubmit` receives
   * the same event. Composer skips the function for input method keys and keys that open
   * suggestions use.
   */
  readonly submitShortcut?:
    | ComposerSubmitShortcut
    | ((event: KeyboardEvent) => boolean)
    | undefined;
  /**
   * Receives files from the picker, paste, drop, or `attach()`. Validate files yourself and call
   * `details.insert` to add chips.
   */
  readonly onAttach?: ((files: File[], details: ComposerAttachDetails<T>) => void) | undefined;
  /** Converts pasted text to a value. Return `[text]` for plain text or `[chip]` for a chip. */
  readonly getPastedValue?:
    | ((text: string, details: ComposerPasteDetails) => ComposerValue<T>)
    | undefined;
  /**
   * Disables the prompt, `Composer.Attach`, and `Composer.Submit`. Disable `Composer.Stop` and
   * custom controls separately.
   */
  readonly disabled?: boolean | undefined;
  /** Allows focus and copying but blocks edits, chip insertion, and submission. */
  readonly readOnly?: boolean | undefined;
  /** The name the form submits the text under. A `Field.Root`'s `name` takes precedence. */
  readonly name?: string | undefined;
  /** Whether the form requires text before it submits. */
  readonly required?: boolean | undefined;
  /** The `id` of the form the prompt belongs to, when it isn't inside it. */
  readonly form?: string | undefined;
  /** Receives the composer's actions, the object `Composer.useActions()` returns. */
  readonly actionsRef?: RefObject<ComposerActions<T> | null> | undefined;
  readonly children?: ReactNode;
}

/**
 * Holds the prompt value, undo history, and settings. Renders no element. Parts and hooks work
 * anywhere inside `Composer.Root`, including portals and siblings of `Composer.Panel`.
 */
export function ComposerRoot<T extends ComposerChip = ComposerChip>({
  value: valueProp,
  defaultValue = NO_VALUE,
  onValueChange,
  toText,
  renderChip,
  chipDeletion = 'whole',
  chipSelectable = true,
  chipDraggable = true,
  getChipDescription = noDescription,
  getChipRemovedMessage,
  getChipSelectedMessage,
  historyKey = '',
  onSubmit,
  submitShortcut = 'enter',
  onAttach,
  getPastedValue,
  disabled: disabledProp = false,
  readOnly = false,
  name,
  required = false,
  form,
  actionsRef,
  children,
}: ComposerRootProps<T>) {
  const field = useFieldRootContext();
  const disabled = use(DisabledContext) || Boolean(field.disabled) || disabledProp;
  const controlled = valueProp !== undefined;
  const [own, setOwn] = useState(defaultValue);
  const value = valueProp ?? own;
  // The editor shows the controlling component's value after every render, so every edit must
  // render, also one that component doesn't take: only then does its value replace it.
  const [, setEdits] = useState(0);

  const options: EditorOptions<T> = {
    onChange: (next, details) => {
      onValueChange?.(next, details);
      if (!details.isCanceled && !controlled) setOwn(next);
      setEdits((count) => count + 1);
    },
    toText,
    chipDeletion,
    chipSelectable,
    chipDraggable,
    getChipDescription,
    onSubmit,
    submitShortcut,
    // Enter checks the form's constraints as its Submit button does, keeping its key event for
    // `onSubmit`.
    // Without `onSubmit`, `requestSubmit` validates once more and finds nothing new.
    reportValidity: () => {
      const form = meta.formValue.current?.form;
      return !form || form.noValidate || form.reportValidity();
    },
    editable: !disabled && !readOnly,
    onAttach,
    getPastedValue,
    getChipRemovedMessage,
    getChipSelectedMessage,
  };
  const latest = useRef({options, defaultValue});
  const [{editor, meta}] = useState(() => {
    let handedOffAt = Number.NEGATIVE_INFINITY;
    let suggestions: symbol | null = null;
    const created = new Editor(options, value, historyKey);
    const context: ComposerMeta = {
      editor: created,
      actions: created.actions,
      formValue: {current: null},
      // The form reads the textarea before React renders the commit.
      fillFormValue: () => {
        created.takeComposed();
        const input = context.formValue.current;
        if (input) input.value = latest.current.options.toText(created.getValue());
      },
      pick: (files, event) => created.pick(files, event),
      takesSubmit: () => latest.current.options.onSubmit !== undefined,
      reset: (event) => {
        const {defaultValue: value, options} = latest.current;
        return created.reset(value, event) ? options.toText(value) : undefined;
      },
      handOff: (element) => {
        if (!element) return undefined;
        if (performance.now() - handedOffAt < HAND_OFF_MS) {
          handedOffAt = Number.NEGATIVE_INFINITY;
          element.focus();
        }
        return () => {
          if (element.ownerDocument.activeElement === element) handedOffAt = performance.now();
        };
      },
      popup: createPromptPopupStore(),
      claimSuggestions: (owner) => {
        if (suggestions !== null && suggestions !== owner)
          throw new Error(
            'A Composer.Root takes one Composer.Suggestions. For several triggers, use one Composer.useSuggestionMatch(triggers) with all your triggers, such as @ and /, and branch on match.character.',
          );
        suggestions = owner;
        return () => {
          if (suggestions === owner) suggestions = null;
        };
      },
    };
    return {editor: created, meta: context};
  });
  // Events read the props of the last render; the editor shows the value of every render.
  useLayoutEffect(() => {
    latest.current = {options, defaultValue};
    const {onSubmit: submit} = options;
    const owner = () => meta.formValue.current?.form;
    editor.setOptions({
      ...options,
      // Without `onSubmit`, the shortcut and `submit()` submit the form the prompt belongs to,
      // found when submitting: the prompt may mount later, or its `form` change. Outside a form
      // there is nothing to submit, and Enter adds a line.
      get onSubmit() {
        const form = owner();
        return (
          submit ??
          (form
            ? () => {
                meta.fillFormValue();
                form.requestSubmit();
              }
            : undefined)
        );
      },
    });
    editor.show(value, historyKey);
  });
  useImperativeHandle(actionsRef, () => editor.actions, [editor]);

  const empty = valueLength(value) === 0;
  const state = useMemo<ComposerState>(
    () => ({empty, disabled, readOnly}),
    [empty, disabled, readOnly],
  );
  const settings = useMemo<ComposerSettings>(
    () => ({disabled, readOnly, name, required, form}),
    [disabled, readOnly, name, required, form],
  );
  const text = toText(value);
  const hosts = useSyncExternalStore(editor.subscribeHosts, editor.hosts, editor.hosts);
  useLayoutEffect(() => editor.hostsRendered(hosts), [editor, hosts]);

  return (
    <ComposerMetaContext value={meta}>
      <ComposerStateContext value={state}>
        <ComposerSettingsContext value={settings}>
          <ComposerTextContext value={text}>
            {children}
            {hosts.map(({chip, content}) =>
              createPortal(
                <ChipHost chip={chip} renderChip={renderChip} editor={editor} />,
                content,
                chip.id,
              ),
            )}
          </ComposerTextContext>
        </ComposerSettingsContext>
      </ComposerStateContext>
    </ComposerMetaContext>
  );
}

interface ChipHostProps<T extends ComposerChip> {
  readonly chip: T;
  readonly renderChip: ((chip: T) => ReactNode) | undefined;
  readonly editor: Editor<T>;
}

/**
 * One chip's content in its host in the prompt. Memoized, so an edit elsewhere in the text doesn't
 * render the chips again.
 */
function ChipHostView<T extends ComposerChip>({chip, renderChip, editor}: ChipHostProps<T>) {
  const selected = useSyncExternalStore(
    editor.subscribe,
    () => editor.isChipSelected(chip.id),
    () => false,
  );
  const host = useMemo<ChipHostContextValue>(() => ({selected}), [selected]);
  return (
    <ChipHostContext value={host}>
      {renderChip ? (
        renderChip(chip)
      ) : (
        <Chip.Root variant="soft" density="compact">
          <Chip.Label>{chip.label}</Chip.Label>
        </Chip.Root>
      )}
    </ChipHostContext>
  );
}

// SAFETY: `memo` drops a component's type parameters; the props are `ChipHostView`'s.
const ChipHost = memo(ChipHostView) as typeof ChipHostView;
