import { describe, expect, it } from 'vitest';
import { createCommands } from '../../application/commands';
import { catalogSet } from '../catalogs';
import { LocalStorageCharacterRepository } from './LocalStorageCharacterRepository';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  failIndexWrite = false;
  failCharacterWrite = false;
  get length() {
    return this.values.size;
  }
  clear() {
    this.values.clear();
  }
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  key(index: number) {
    return [...this.values.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
  setItem(key: string, value: string) {
    if (this.failCharacterWrite && key.startsWith('gloria-character-'))
      throw new DOMException('Storage full', 'QuotaExceededError');
    if (this.failIndexWrite && key === 'gloria-library-index')
      throw new DOMException('Storage full', 'QuotaExceededError');
    this.values.set(key, value);
  }
}

const createCharacter = createCommands(catalogSet).createSiphon;
const character = (id: string, name = 'Лист') => ({
  ...createCharacter({
    name,
    age: null,
    personality: ['черта', 'черта'],
    extraGene: null,
    geneticCompensation: true,
    selectedImplant: null,
    implantCompensation: true,
    neurocomputer: false,
  }),
  id,
});

describe('LocalStorageCharacterRepository', () => {
  it('stores independent character records and lists metadata', async () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageCharacterRepository(storage, () => '2026-01-01T00:00:00.000Z');
    await repository.save(character('one', 'Первый'));
    await repository.save(character('two', 'Второй'));
    expect(await repository.findById('one')).toMatchObject({ id: 'one', profile: { name: 'Первый' } });
    expect(await repository.findAll()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'one', name: 'Первый' }),
        expect.objectContaining({ id: 'two', name: 'Второй' }),
      ]),
    );
  });

  it('rebuilds a damaged index and skips a damaged character record', async () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageCharacterRepository(storage);
    await repository.save(character('ok'));
    storage.setItem('gloria-library-index', '{broken');
    storage.setItem('gloria-character-broken', '{broken');
    expect(await repository.findAll()).toHaveLength(1);
    expect(JSON.parse(storage.getItem('gloria-library-index') ?? 'null').entries).toHaveLength(1);
  });

  it('keeps a successfully written character if the index update fails', async () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageCharacterRepository(storage);
    storage.failIndexWrite = true;
    await expect(repository.save(character('survives'))).resolves.toMatchObject({ id: 'survives' });
    expect(await repository.findById('survives')).toMatchObject({ id: 'survives' });
    expect(await repository.findAll()).toHaveLength(1);
  });

  it('does not replace the last valid character when writing the record fails', async () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageCharacterRepository(storage);
    await repository.save(character('same-id', 'Сохранённый лист'));
    storage.failCharacterWrite = true;

    await expect(repository.save(character('same-id', 'Несохранённый лист'))).rejects.toThrow();
    expect(await repository.findById('same-id')).toMatchObject({ profile: { name: 'Сохранённый лист' } });
    expect(await repository.findAll()).toHaveLength(1);
  });

  it('deletes only the requested character', async () => {
    const storage = new MemoryStorage();
    const repository = new LocalStorageCharacterRepository(storage);
    await repository.save(character('keep'));
    await repository.save(character('remove'));
    await repository.delete('remove');
    expect(await repository.findById('remove')).toBeNull();
    expect(await repository.findAll()).toHaveLength(1);
  });
});
