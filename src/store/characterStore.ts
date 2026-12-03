import { create } from 'zustand';
import type { Character } from '../domain/types';

interface CharacterStore {
  character: Character | null;
  setCharacter: (next: Character | null | ((current: Character | null) => Character | null)) => void;
}

export const useCharacterStore = create<CharacterStore>((set) => ({
  character: null,
  setCharacter: (next) => set((state) => ({ character: typeof next === 'function' ? next(state.character) : next })),
}));
