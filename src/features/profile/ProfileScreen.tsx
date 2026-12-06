import { useState } from 'react';
import type { Character } from '../../domain/types';
import { replaceImportedCharacter, setTritBalance, updateProfile } from '../../application/commands';

export function ProfileScreen({
  character,
  updateCharacter,
  prepareImport,
  onExport,
}: {
  character: Character;
  updateCharacter: (fn: (current: Character) => Character) => void;
  prepareImport: (file: File) => Promise<{ success: true; character: Character } | { success: false; error: string }>;
  onExport: (character: Character) => void;
}) {
  const [importError, setImportError] = useState('');
  const field = (key: keyof Character['profile'], value: string | number | null | string[]) =>
    updateCharacter((current) => {
      return updateProfile(current, { [key]: value });
    });
  const handleFile = async (file?: File) => {
    if (!file) return;
    setImportError('');
    try {
      const result = await prepareImport(file);
      if (!result.success) {
        setImportError(result.error);
        return;
      }
      if (window.confirm(`Заменить текущий лист персонажем «${result.character.profile.name || 'Без имени'}»?`))
        updateCharacter((current) => replaceImportedCharacter(current, result.character));
    } catch {
      setImportError('Не удалось прочитать файл JSON. Текущий лист не изменён.');
    }
  };
  return (
    <div className="profile-layout">
      <section className="panel">
        <div className="eyebrow">ПРОФИЛЬ ПЕРСОНАЖА</div>
        <h2>Личные данные</h2>
        <div className="profile-editor">
          <label>
            Имя
            <input value={character.profile.name} onChange={(e) => field('name', e.target.value)} />
          </label>
          <label>
            Возраст
            <NumericInput
              type="number"
              min="0"
              value={character.profile.age ?? ''}
              onChange={(e) => field('age', e.target.value === '' ? null : Number(e.target.value))}
            />
          </label>
          <label>
            Черты характера <small>Введите через запятую</small>
            <input
              value={character.profile.personality.join(', ')}
              onChange={(e) =>
                field(
                  'personality',
                  e.target.value
                    .split(',')
                    .map((v) => v.trim())
                    .filter(Boolean),
                )
              }
            />
          </label>
          <label className="span-all">
            Предыстория
            <textarea
              rows={4}
              value={character.profile.backstory}
              onChange={(e) => field('backstory', e.target.value)}
            />
          </label>
        </div>
      </section>
      <section className="panel">
        <div className="eyebrow">СОСТОЯНИЕ</div>
        <h2>Финансы</h2>
        <div className="profile-editor">
          <label>
            Баланс TR
            <NumericInput
              type="number"
              value={character.trits}
              onChange={(e) => updateCharacter((current) => setTritBalance(current, Number(e.target.value)))}
            />
          </label>
        </div>
      </section>
      <section className="panel">
        <div className="eyebrow">РЕЗЕРВНАЯ КОПИЯ</div>
        <h2>Сохранение листа</h2>
        <p className="muted">
          Лист хранится только в этом браузере. Экспортируйте JSON, чтобы перенести его на другое устройство.
        </p>
        <div className="persistence-actions">
          <button className="primary-button" onClick={() => onExport(character)}>
            Экспорт JSON <span>↓</span>
          </button>
          <label className="quiet-button file-button">
            Импорт JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>
        </div>
        {importError && <div className="error-note import-error">{importError} Текущий лист сохранён.</div>}
      </section>
    </div>
  );
}
import { NumericInput } from '../../shared/ui/NumericInput';
