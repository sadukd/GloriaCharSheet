import type { CharacterMetadata } from '../../application/ports/characterRepository';
import type { Character } from '../../domain/types';

export function LibraryScreen({
  entries,
  species,
  onOpen,
  onDelete,
  onCreate,
  prepareImport,
  findCharacter,
  saveImportedCharacter,
}: {
  entries: CharacterMetadata[];
  species: { id: string; name: string }[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onCreate: () => void;
  prepareImport: (file: File) => Promise<{ success: true; character: Character } | { success: false; error: string }>;
  findCharacter: (id: string) => Promise<Character | null>;
  saveImportedCharacter: (character: Character) => Promise<boolean>;
}) {
  const handleImport = async (file?: File) => {
    if (!file) return;
    try {
      const imported = await prepareImport(file);
      if (!imported.success) {
        window.alert(imported.error);
        return;
      }
      const exists = await findCharacter(imported.character.id);
      if (exists && !window.confirm(`Заменить лист «${imported.character.profile.name || 'Без имени'}» с таким же ID?`))
        return;
      if (!(await saveImportedCharacter(imported.character)))
        window.alert('Не удалось импортировать JSON. Библиотека не изменена.');
    } catch {
      window.alert('Не удалось импортировать JSON. Библиотека не изменена.');
    }
  };
  return (
    <section className="panel library-screen">
      <div className="eyebrow">ЛОКАЛЬНАЯ БИБЛИОТЕКА</div>
      <div className="heading-row">
        <div>
          <h2>Листы персонажей</h2>
          <p className="muted">Персонажи хранятся в этом браузере на устройстве.</p>
        </div>
        <div className="item-actions">
          <label className="quiet-button file-button">
            Импорт JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={(event) => {
                void handleImport(event.target.files?.[0]);
                event.currentTarget.value = '';
              }}
            />
          </label>
          <button className="primary-button" onClick={onCreate}>
            Создать лист <span>＋</span>
          </button>
        </div>
      </div>
      {entries.length === 0 ? (
        <div className="empty-state">Листов пока нет. Создайте персонажа или импортируйте JSON.</div>
      ) : (
        <div className="entity-list">
          {entries.map((entry) => (
            <article className="entity-row" key={entry.id}>
              <div>
                <strong>{entry.name || 'Без имени'}</strong>
                <p>
                  {species.find((item) => item.id === entry.speciesId)?.name ?? entry.speciesId} · День {entry.day}
                </p>
                <small>Изменён: {entry.updatedAt ? new Date(entry.updatedAt).toLocaleString('ru') : '—'}</small>
              </div>
              <div className="item-actions">
                <button className="text-action" onClick={() => onOpen(entry.id)}>
                  Открыть
                </button>
                <button
                  className="text-action danger"
                  onClick={() => {
                    if (window.confirm('Удалить лист персонажа из этого браузера? Это действие нельзя отменить.'))
                      onDelete(entry.id);
                  }}
                >
                  Удалить
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
