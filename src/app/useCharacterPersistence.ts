import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import type { Character } from '../domain/types';
import { DomainError } from '../domain/errors';
import { validateCharacterState } from '../application/character/commands';
import {
  deleteCharacter,
  listCharacters,
  openCharacter,
  saveCharacter as saveCharacterUseCase,
} from '../application/library/useCases';
import { useCharacterStore } from '../store/characterStore';
import { useLibraryStore } from '../store/libraryStore';
import { downloadCharacter, validateImportedCharacter } from '../infrastructure/storage';
import { LocalStorageCharacterRepository } from '../infrastructure/storage/LocalStorageCharacterRepository';

const characterRepository = new LocalStorageCharacterRepository();

export function useCharacterPersistence(routeCharacterId: string | null, navigate: NavigateFunction) {
  const character = useCharacterStore((state) => state.character);
  const setCharacter = useCharacterStore((state) => state.setCharacter);
  const entries = useLibraryStore((state) => state.entries);
  const setEntries = useLibraryStore((state) => state.setEntries);
  const [saveError, setSaveError] = useState(false);
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const persistedCharacter = useRef(character);
  const writeQueue = useRef(Promise.resolve());
  const reportFailure = (error: unknown, fallback: string) => {
    setSaveError(true);
    setSaveErrorMessage(error instanceof DomainError ? error.message : fallback);
  };
  const clearFailure = () => {
    setSaveError(false);
    setSaveErrorMessage(null);
  };

  const commitCharacter = useCallback(
    (change: Character | ((current: Character) => Character)) => {
      const operation = writeQueue.current
        .then(async () => {
          const current = persistedCharacter.current;
          if (!current) return;
          const next = validateCharacterState(typeof change === 'function' ? change(current) : change);
          const metadata = await saveCharacterUseCase(characterRepository, next);
          persistedCharacter.current = next;
          setCharacter(next);
          setEntries((entriesNow) => [...entriesNow.filter((entry) => entry.id !== metadata.id), metadata]);
          clearFailure();
        })
        .catch((error: unknown) => {
          reportFailure(error, 'Не удалось сохранить изменения персонажа.');
        });
      writeQueue.current = operation;
      return operation;
    },
    [setCharacter, setEntries],
  );

  useEffect(() => {
    void listCharacters(characterRepository)
      .then(setEntries)
      .catch((error: unknown) => reportFailure(error, 'Не удалось загрузить список персонажей.'));
  }, [setEntries]);

  useEffect(() => {
    if (!routeCharacterId || character?.id === routeCharacterId) return;
    let active = true;
    void writeQueue.current
      .then(() => openCharacter(characterRepository, routeCharacterId))
      .then((opened) => {
        if (!active) return;
        if (opened) {
          persistedCharacter.current = opened;
          setCharacter(opened);
        } else navigate('/library', { replace: true });
      })
      .catch((error: unknown) => {
        if (active) reportFailure(error, 'Не удалось открыть сохранённого персонажа.');
      });
    return () => {
      active = false;
    };
  }, [routeCharacterId, character?.id, setCharacter, navigate]);

  const create = useCallback(
    (value: Character): Promise<boolean> => {
      const operation = writeQueue.current
        .then(async () => {
          const validCharacter = validateCharacterState(value);
          const metadata = await saveCharacterUseCase(characterRepository, validCharacter);
          setEntries((current) => [...current.filter((entry) => entry.id !== metadata.id), metadata]);
          persistedCharacter.current = validCharacter;
          setCharacter(validCharacter);
          navigate(`/character/${validCharacter.id}/home`);
          return true;
        })
        .catch((error: unknown) => {
          reportFailure(error, 'Не удалось сохранить нового персонажа.');
          return false;
        });
      writeQueue.current = operation.then(() => undefined);
      return operation;
    },
    [navigate, setCharacter, setEntries],
  );

  const saveImportedCharacter = useCallback(
    (value: Character) => {
      const operation = writeQueue.current
        .then(async () => {
          const validCharacter = validateCharacterState(value);
          const metadata = await saveCharacterUseCase(characterRepository, validCharacter);
          setEntries((current) => [...current.filter((entry) => entry.id !== metadata.id), metadata]);
          if (persistedCharacter.current?.id === validCharacter.id) {
            persistedCharacter.current = validCharacter;
            setCharacter(validCharacter);
          }
          clearFailure();
          return true;
        })
        .catch((error: unknown) => {
          reportFailure(error, 'Не удалось сохранить импортированный персонаж.');
          return false;
        });
      writeQueue.current = operation.then(() => undefined);
      return operation;
    },
    [setCharacter, setEntries],
  );

  const findCharacter = useCallback(
    (id: string) => writeQueue.current.then(() => openCharacter(characterRepository, id)),
    [],
  );

  const remove = useCallback(
    (id: string) => {
      const operation = writeQueue.current
        .then(() => deleteCharacter(characterRepository, id))
        .then(() => {
          setEntries((current) => current.filter((entry) => entry.id !== id));
          if (character?.id === id) {
            persistedCharacter.current = null;
            setCharacter(null);
          }
        })
        .catch((error: unknown) => reportFailure(error, 'Не удалось удалить персонажа.'));
      writeQueue.current = operation;
    },
    [character?.id, setCharacter, setEntries],
  );

  const prepareImport = async (
    file: File,
  ): Promise<{ success: true; character: Character } | { success: false; error: string }> => {
    try {
      const imported = validateImportedCharacter(JSON.parse(await file.text()));
      return imported.success ? { success: true, character: imported.data } : { success: false, error: imported.error };
    } catch {
      return { success: false, error: 'Не удалось прочитать файл JSON. Текущий лист не изменён.' };
    }
  };

  return {
    character,
    entries,
    saveError,
    saveErrorMessage,
    setEntries,
    commitCharacter,
    create,
    saveImportedCharacter,
    findCharacter,
    remove,
    prepareImport,
    exportCharacter: downloadCharacter,
  };
}
