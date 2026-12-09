import { create } from "zustand";

/** Questions sent to Rudolph from outside the chat (⌘K palette, buttons). The mounted Chat picks them up. */
export const useChatInbox = create<{ pending: { text: string; nonce: number } | null; ask: (text: string) => void; take: () => string | null }>(
  (set, get) => ({
    pending: null,
    ask: (text) => set((s) => ({ pending: { text, nonce: (s.pending?.nonce ?? 0) + 1 } })),
    take: () => {
      const p = get().pending;
      if (p) set({ pending: null });
      return p?.text ?? null;
    },
  }),
);
