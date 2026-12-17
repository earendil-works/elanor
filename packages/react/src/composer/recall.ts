import {useCallback, type KeyboardEvent} from 'react';

import {useComposerMeta} from './context.ts';
import type {ComposerRecallFrom} from './editor/editor.ts';
import type {ComposerChip, ComposerValue} from './editor/model.ts';

export interface ComposerRecallOptions {
  /**
   * Start recall on the first line (`first-line`, the default) or only in an empty prompt
   * (`empty`).
   */
  readonly from?: ComposerRecallFrom | undefined;
}

/**
 * Returns an `onKeyDown` handler for `Composer.Prompt`. Pass sent messages oldest first, including
 * chips. ArrowUp on the first line recalls earlier messages. ArrowDown on the last line returns
 * toward the draft. Recall skips messages equal to the current value. Editing a recalled message
 * makes it the draft. Throws outside `Composer.Root`.
 */
export function useRecall<T extends ComposerChip = ComposerChip>(
  messages: readonly ComposerValue<T>[],
  {from = 'first-line'}: ComposerRecallOptions = {},
): (event: KeyboardEvent<HTMLElement>) => void {
  const {editor} = useComposerMeta('Composer.useRecall');
  return useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (editor.recallKey(event.nativeEvent, messages, from)) event.preventDefault();
    },
    [editor, messages, from],
  );
}
