import type { Character } from '../../domain/types';
import type { CharacterMetadata, CharacterRepository } from '../../application/ports/characterRepository';
import { validateImportedCharacter } from '../storage';

const INDEX_KEY = 'gloria-library-index';
const CHARACTER_PREFIX = 'gloria-character-';
const INDEX_VERSION = 1;

interface LibraryIndex {
  schemaVersion: number;
  entries: CharacterMetadata[];
}

function parseIndex(serialized: string | null): LibraryIndex {
  if (!serialized) return { schemaVersion: INDEX_VERSION, entries: [] };
  const parsed: unknown = JSON.parse(serialized);
  if (!parsed || typeof parsed !== 'object' || !('schemaVersion' in parsed) || !('entries' in parsed))
    throw new Error('Индекс библиотеки повреждён.');
  const candidate = parsed as LibraryIndex;
  if (candidate.schemaVersion !== INDEX_VERSION || !Array.isArray(candidate.entries))
    throw new Error('Версия индекса библиотеки не поддерживается.');
  return candidate;
}

function metadata(character: Character, createdAt: string, updatedAt: string): CharacterMetadata {
  return {
    id: character.id,
    name: character.profile.name,
    speciesId: character.profile.speciesId,
    createdAt,
    updatedAt,
    day: character.day,
  };
}

export class LocalStorageCharacterRepository implements CharacterRepository {
  constructor(
    private readonly storage: Storage = localStorage,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  async findAll(): Promise<CharacterMetadata[]> {
    const characters: Character[] = [];
    for (let index = 0; index < this.storage.length; index += 1) {
      const key = this.storage.key(index);
      if (!key?.startsWith(CHARACTER_PREFIX)) continue;
      const id = key.slice(CHARACTER_PREFIX.length);
      try {
        const parsed = validateImportedCharacter(JSON.parse(this.storage.getItem(key) ?? 'null'));
        if (parsed.success && parsed.data.id === id) characters.push(parsed.data);
      } catch {
        /* A damaged record does not hide other characters. */
      }
    }
    const index = this.tryReadIndex();
    const known = new Map(index?.entries.map((entry) => [entry.id, entry]) ?? []);
    const timestamp = this.now();
    const records = characters.map((character) => {
      const previous = known.get(character.id);
      return metadata(character, previous?.createdAt ?? timestamp, previous?.updatedAt ?? timestamp);
    });
    if (!index || records.length !== index.entries.length || records.some((entry) => !known.has(entry.id))) {
      try {
        this.storage.setItem(
          INDEX_KEY,
          JSON.stringify({ schemaVersion: INDEX_VERSION, entries: records } satisfies LibraryIndex),
        );
      } catch {
        /* Character records remain readable if the index cannot be written. */
      }
    }
    return records;
  }

  async findById(id: string): Promise<Character | null> {
    const serialized = this.storage.getItem(`${CHARACTER_PREFIX}${id}`);
    if (!serialized) return null;
    const result = validateImportedCharacter(JSON.parse(serialized));
    if (!result.success || result.data.id !== id)
      throw new Error(result.success ? 'ID листа не совпадает с ключом сохранения.' : result.error);
    return result.data;
  }

  async save(character: Character): Promise<CharacterMetadata> {
    const validated = validateImportedCharacter(character);
    if (!validated.success) throw new Error(`Некорректный лист персонажа: ${validated.error}`);
    const key = `${CHARACTER_PREFIX}${character.id}`;
    const currentIndex = this.tryReadIndex();
    const previous = currentIndex?.entries.find((entry) => entry.id === character.id);
    const timestamp = this.now();
    const entry = metadata(character, previous?.createdAt ?? timestamp, timestamp);
    this.storage.setItem(key, JSON.stringify(character));
    try {
      const entries = (currentIndex?.entries ?? []).filter((item) => item.id !== character.id);
      this.storage.setItem(
        INDEX_KEY,
        JSON.stringify({ schemaVersion: INDEX_VERSION, entries: [...entries, entry] } satisfies LibraryIndex),
      );
    } catch {
      // The character write is the commit point; the index is rebuilt from character records.
    }
    return entry;
  }

  async delete(id: string): Promise<void> {
    this.storage.removeItem(`${CHARACTER_PREFIX}${id}`);
    try {
      const index = this.tryReadIndex();
      if (index)
        this.storage.setItem(
          INDEX_KEY,
          JSON.stringify({ ...index, entries: index.entries.filter((entry) => entry.id !== id) }),
        );
    } catch {
      /* A stale index is repaired from saved character records on next read. */
    }
  }

  private tryReadIndex(): LibraryIndex | null {
    try {
      return parseIndex(this.storage.getItem(INDEX_KEY));
    } catch {
      return null;
    }
  }
}
