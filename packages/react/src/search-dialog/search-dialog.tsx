import {Autocomplete as BaseAutocomplete} from '@base-ui/react/autocomplete';
import {Dialog as BaseDialog} from '@base-ui/react/dialog';
import {CloseIcon} from '@earendil-works/elanor-icons-react/close';
import {SearchIcon} from '@earendil-works/elanor-icons-react/search';
import {
  createContext,
  useContext,
  useRef,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from 'react';

import {IconButton} from '../icon-button/icon-button.tsx';
import * as ScrollArea from '../scroll-area/index.ts';
import type {ScrollAreaRootProps, ScrollAreaRootState} from '../scroll-area/scroll-area.tsx';
import {classes, mergeClassName} from '../utils/class-names.ts';
import {isPlainClick} from '../utils/events.ts';

import styles from './search-dialog.module.css';

export type {
  DialogRootActions as SearchDialogRootActions,
  DialogRootChangeEventReason as SearchDialogRootChangeEventReason,
  DialogRootChangeEventDetails as SearchDialogRootChangeEventDetails,
} from '@base-ui/react/dialog';

export type SearchDialogHandle<Payload = unknown> = BaseDialog.Handle<Payload>;

const CloseContext = /* @__PURE__ */ createContext<() => void>(() => {});

export type SearchDialogRootProps<Payload = unknown> = BaseDialog.Root.Props<Payload>;

/**
 * A search that opens in a modal dialog. Put a `Trigger` and a `Popup` inside. For a keyboard
 * shortcut, pass a `handle` from `createHandle()` and call `open(null)` from your key listener.
 */
export function SearchDialogRoot<Payload = unknown>({
  actionsRef: actionsRefProp,
  ...props
}: SearchDialogRootProps<Payload>) {
  // Choosing a result closes the dialog through Base UI's actions.
  const ownActionsRef = useRef<BaseDialog.Root.Actions>(null);
  const actionsRef = actionsRefProp ?? ownActionsRef;
  const close = () => actionsRef.current?.close();

  return (
    <CloseContext.Provider value={close}>
      <BaseDialog.Root {...props} actionsRef={actionsRef} />
    </CloseContext.Provider>
  );
}

export interface SearchDialogTriggerProps extends Omit<BaseDialog.Trigger.Props, 'children'> {
  /** The trigger's text, such as "Search documentation". */
  readonly children?: ReactNode;
  /** Displays keys on devices that support hover. Bind the shortcut yourself. */
  readonly shortcut?: ReactNode;
}

/**
 * Opens the dialog. It looks like a search field, with its text as the placeholder. Renders
 * `data-search-dialog-trigger`.
 */
export function SearchDialogTrigger({
  ref,
  shortcut,
  children,
  className,
  ...props
}: SearchDialogTriggerProps) {
  return (
    <BaseDialog.Trigger
      {...props}
      ref={ref}
      data-search-dialog-trigger=""
      className={mergeClassName<BaseDialog.Trigger.State>(styles.trigger, className)}
    >
      <span className={styles.icon} aria-hidden="true">
        <SearchIcon />
      </span>
      <span className={styles.triggerLabel}>{children}</span>
      {shortcut ? (
        <span className={styles.triggerShortcut} aria-hidden="true">
          {shortcut}
        </span>
      ) : null}
    </BaseDialog.Trigger>
  );
}

export type SearchDialogBackdropVariant = 'default' | 'blur';

export interface SearchDialogPopupProps
  extends
    Omit<BaseDialog.Popup.Props, 'children'>,
    Pick<BaseAutocomplete.Root.Props<string>, 'value' | 'defaultValue' | 'onValueChange'> {
  /** `blur` blurs the page behind the backdrop this part renders. */
  readonly backdropVariant?: SearchDialogBackdropVariant | undefined;
  /** The accessible name, such as "Search documentation". */
  readonly 'aria-label': string;
  readonly children?: ReactNode;
}

/**
 * Contains `Form`, `Results`, and `Footer`, in that order. Control the query here with
 * `value` and `onValueChange`. The dialog selects the first result as matches arrive. Renders
 * `data-search-dialog-popup`.
 */
export function SearchDialogPopup({
  ref,
  backdropVariant = 'default',
  value,
  defaultValue,
  onValueChange,
  className,
  children,
  ...props
}: SearchDialogPopupProps) {
  return (
    <BaseDialog.Portal>
      <BaseDialog.Backdrop className={styles.backdrop} data-variant={backdropVariant} />
      <BaseDialog.Popup
        {...props}
        ref={ref}
        data-search-dialog-popup=""
        className={mergeClassName<BaseDialog.Popup.State>(styles.popup, className)}
      >
        <BaseAutocomplete.Root
          inline
          open
          mode="none"
          autoHighlight="always"
          keepHighlight
          value={value}
          defaultValue={defaultValue}
          onValueChange={onValueChange}
        >
          {children}
        </BaseAutocomplete.Root>
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  );
}

export interface SearchDialogFormProps extends FormHTMLAttributes<HTMLFormElement> {
  readonly ref?: Ref<HTMLFormElement> | undefined;
}

/** Holds `Input` and `Close`. Without results, Enter submits the form. */
export function SearchDialogForm({ref, className, ...props}: SearchDialogFormProps) {
  return <form role="search" {...props} ref={ref} className={classes(styles.form, className)} />;
}

export interface SearchDialogInputProps extends Omit<BaseAutocomplete.Input.Props, 'type'> {}

// ⌘, Ctrl, or Alt with Enter opens the selected result in a new tab and leaves the search open,
// as a modified click does. The field names the selected result in `aria-activedescendant`.
function openSelectedResultInNewTab(event: KeyboardEvent<HTMLInputElement>): void {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  if (!event.metaKey && !event.ctrlKey && !event.altKey) return;
  const input = event.currentTarget;
  const selectedId = input.getAttribute('aria-activedescendant');
  const href = selectedId
    ? input.ownerDocument.getElementById(selectedId)?.getAttribute('href')
    : null;
  if (!href) return;
  event.preventDefault();
  event.stopPropagation();
  input.ownerDocument.defaultView?.open(href, '_blank', 'noopener,noreferrer');
}

/**
 * A combobox that takes focus when the dialog opens. Give it an accessible name.
 * Uses `type="text"` so Escape closes the dialog instead of clearing the query. Renders
 * `data-search-dialog-input`.
 */
export function SearchDialogInput({
  ref,
  className,
  onKeyDownCapture,
  ...props
}: SearchDialogInputProps) {
  return (
    <span className={styles.field}>
      <span className={styles.icon} aria-hidden="true">
        <SearchIcon />
      </span>
      <BaseAutocomplete.Input
        autoComplete="off"
        // Queries are names and terms, which touch keyboards would capitalize or "correct".
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="go"
        {...props}
        onKeyDownCapture={(event) => {
          onKeyDownCapture?.(event);
          if (!event.defaultPrevented) openSelectedResultInNewTab(event);
        }}
        ref={ref}
        type="text"
        data-search-dialog-input=""
        className={mergeClassName<BaseAutocomplete.Input.State>(styles.input, className)}
      />
    </span>
  );
}

export interface SearchDialogCloseProps extends Omit<BaseDialog.Close.Props, 'children'> {
  /** The accessible name, such as "Close search". */
  readonly 'aria-label': string;
}

/** Closes the dialog. */
export function SearchDialogClose({ref, ...props}: SearchDialogCloseProps) {
  return (
    <BaseDialog.Close {...props} ref={ref} render={<IconButton />}>
      <CloseIcon />
    </BaseDialog.Close>
  );
}

export interface SearchDialogResultsProps extends Omit<ScrollAreaRootProps, 'children'> {
  readonly children?: ReactNode;
}

/**
 * The area below the form, for `Message`s, the `List`, and a `Status`. It scrolls in a scroll
 * area, whose scrollbar overlays the results instead of narrowing them. Renders
 * `data-search-dialog-results`.
 */
export function SearchDialogResults({className, children, ...props}: SearchDialogResultsProps) {
  return (
    <ScrollArea.Root
      {...props}
      data-search-dialog-results=""
      className={mergeClassName<ScrollAreaRootState>(styles.results, className)}
    >
      <ScrollArea.Viewport className={styles.resultsViewport}>
        <ScrollArea.Content className={styles.resultsContent}>{children}</ScrollArea.Content>
      </ScrollArea.Viewport>
      <ScrollArea.Scrollbar>
        <ScrollArea.Thumb />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}

export interface SearchDialogStatusProps extends BaseAutocomplete.Status.Props {}

/** Put the result count here, such as "5 results". Only screen readers announce it. */
export function SearchDialogStatus({ref, className, ...props}: SearchDialogStatusProps) {
  return (
    <BaseAutocomplete.Status
      {...props}
      ref={ref}
      className={mergeClassName<BaseAutocomplete.Status.State>(styles.visuallyHidden, className)}
    />
  );
}

export interface SearchDialogMessageProps extends HTMLAttributes<HTMLDivElement> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
}

/**
 * What the results area shows instead of results, such as an `EmptyState`. Renders
 * `data-search-dialog-message`.
 */
export function SearchDialogMessage({ref, className, ...props}: SearchDialogMessageProps) {
  return (
    <div
      {...props}
      ref={ref}
      data-search-dialog-message=""
      className={classes(styles.message, className)}
    />
  );
}

export interface SearchDialogListProps extends BaseAutocomplete.List.Props {
  /** The accessible name, such as "Results". */
  readonly 'aria-label': string;
}

/**
 * The results, a listbox the field controls. Put `Result`s inside. Renders
 * `data-search-dialog-list`.
 */
export function SearchDialogList({ref, className, ...props}: SearchDialogListProps) {
  return (
    <BaseAutocomplete.List
      {...props}
      ref={ref}
      data-search-dialog-list=""
      className={mergeClassName<BaseAutocomplete.List.State>(styles.list, className)}
    />
  );
}

export interface SearchDialogResultProps extends BaseAutocomplete.Item.Props {
  /** The result's URL. Choosing the result follows it. */
  readonly href: string;
}

// Results are links by default; Base UI merges the item's props, including `href`, into them.
const renderResultLink: BaseAutocomplete.Item.Props['render'] = ({children, ...props}) => (
  <a {...props}>{children}</a>
);

/**
 * A link with `ResultContext`, `ResultTitle`, and `ResultExcerpt` inside. The selected link
 * gets the active fill. `value` defaults to `href`. Pass your router's link as `render`
 * to replace the default `a` element. It receives `href`. Renders `data-search-dialog-result`.
 */
export function SearchDialogResult({
  ref,
  href,
  value,
  className,
  onClick,
  render = renderResultLink,
  ...props
}: SearchDialogResultProps) {
  const close = useContext(CloseContext);
  return (
    <BaseAutocomplete.Item
      {...props}
      {...{href}}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented && isPlainClick(event)) close();
      }}
      ref={ref}
      value={value ?? href}
      render={render}
      data-search-dialog-result=""
      className={mergeClassName<BaseAutocomplete.Item.State>(styles.result, className)}
    />
  );
}

export interface SearchDialogResultContextProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

/** Where the result sits, such as its section. Renders `data-search-dialog-result-context`. */
export function SearchDialogResultContext({
  ref,
  className,
  ...props
}: SearchDialogResultContextProps) {
  return (
    <span
      {...props}
      ref={ref}
      data-search-dialog-result-context=""
      className={classes(styles.resultContext, className)}
    />
  );
}

export interface SearchDialogResultTitleProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

/** Renders `data-search-dialog-result-title`. */
export function SearchDialogResultTitle({ref, className, ...props}: SearchDialogResultTitleProps) {
  return (
    <span
      {...props}
      ref={ref}
      data-search-dialog-result-title=""
      className={classes(styles.resultTitle, className)}
    />
  );
}

export interface SearchDialogResultExcerptProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

/** Up to two lines of the matching text. Renders `data-search-dialog-result-excerpt`. */
export function SearchDialogResultExcerpt({
  ref,
  className,
  ...props
}: SearchDialogResultExcerptProps) {
  return (
    <span
      {...props}
      ref={ref}
      data-search-dialog-result-excerpt=""
      className={classes(styles.resultExcerpt, className)}
    />
  );
}

export interface SearchDialogFooterProps extends HTMLAttributes<HTMLDivElement> {
  readonly ref?: Ref<HTMLDivElement> | undefined;
}

/**
 * The bottom row, for `Hint`s. Shown on devices that hover, which usually have keyboards. Renders
 * `data-search-dialog-footer`.
 */
export function SearchDialogFooter({ref, className, ...props}: SearchDialogFooterProps) {
  return (
    <div
      {...props}
      ref={ref}
      data-search-dialog-footer=""
      className={classes(styles.footer, className)}
    />
  );
}

export interface SearchDialogHintProps extends HTMLAttributes<HTMLSpanElement> {
  readonly ref?: Ref<HTMLSpanElement> | undefined;
}

/**
 * A key hint, such as `KeyboardKey`s followed by what they do. Renders `data-search-dialog-hint`.
 */
export function SearchDialogHint({ref, className, ...props}: SearchDialogHintProps) {
  return (
    <span
      {...props}
      ref={ref}
      data-search-dialog-hint=""
      className={classes(styles.hint, className)}
    />
  );
}
