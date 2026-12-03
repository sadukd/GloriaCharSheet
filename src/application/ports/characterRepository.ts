import type { Character } from '../../domain/types';

export interface CharacterMetadata {
  id: string;
  name: string;
  speciesId: string;
  createdAt: string;
  updatedAt: string;
  day: number;
}

export interface CharacterRepository {
  findAll(): Promise<CharacterMetadata[]>;
  findById(id: string): Promise<Character | null>;
  save(character: Character): Promise<CharacterMetadata>;
  delete(id: string): Promise<void>;
}
