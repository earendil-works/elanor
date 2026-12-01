import {createContext, use} from 'react';

export interface MessageContextValue {
  /** The id `Message.Sender` takes, so Root is labelled by it. */
  readonly senderId: string;
  readonly time: string | undefined;
}

export const MessageContext = /* @__PURE__ */ createContext<MessageContextValue | null>(null);

export function useMessageContext(part: string): MessageContextValue {
  const value = use(MessageContext);
  if (value === null) throw new Error(`${part} must be inside Message.Root.`);
  return value;
}
