import { create } from 'zustand';
import type { CharacterMetadata } from '../application/ports/characterRepository';

interface LibraryState {
  entries: CharacterMetadata[];
  setEntries(entries: CharacterMetadata[] | ((current: CharacterMetadata[]) => CharacterMetadata[])): void;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  entries: [],
  setEntries: (entries) =>
    set((state) => ({ entries: typeof entries === 'function' ? entries(state.entries) : entries })),
}));
