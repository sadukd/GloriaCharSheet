import type { Character } from '../../domain/types';
import type { CharacterRepository } from '../ports/characterRepository';

export function listCharacters(repository: CharacterRepository) {
  return repository.findAll();
}

export function openCharacter(repository: CharacterRepository, id: string) {
  return repository.findById(id);
}

export function saveCharacter(repository: CharacterRepository, character: Character) {
  return repository.save(character);
}

export function deleteCharacter(repository: CharacterRepository, id: string) {
  return repository.delete(id);
}
