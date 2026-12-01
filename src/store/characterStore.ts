import { create } from 'zustand';
import type { Character } from '../domain/types';
import { loadCharacter } from '../infrastructure/storage';

interface CharacterStore {
  character: Character | null;
  setCharacter: (next: Character | null | ((current: Character | null) => Character | null)) => void;
}

export const useCharacterStore = create<CharacterStore>((set) => ({
  character: loadCharacter(),
  setCharacter: (next) => set((state) => ({ character: typeof next === 'function' ? next(state.character) : next })),
}));
