import { useState } from 'react';
import type { AbilityDefinition, Character } from '../../domain/types';
import {
  addAspect,
  addSkill,
  adjustInspiration,
  adjustSpeciesResource,
  removeAspect,
  removeSkill,
  updateAspect,
  updateSkill,
} from '../../application/commands';

export function AbilitiesScreen({
  character,
  updateCharacter,
  abilities,
  useSkill,
  endCombat,
  startSession,
}: {
  character: Character;
  updateCharacter: (fn: (current: Character) => Character) => void;
  abilities: readonly AbilityDefinition[];
  useSkill: (character: Character, skillId: string) => Character;
  endCombat: (character: Character) => Character;
  startSession: (character: Character) => Character;
}) {
  const [kind, setKind] = useState<'aspect' | 'skill'>('aspect');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [maxUses, setMaxUses] = useState(1);
  const [resetTrigger, setResetTrigger] = useState<'combat' | 'day'>('combat');
  const [editing, setEditing] = useState<{
    kind: 'aspect' | 'skill';
    id: string;
    name: string;
    description: string;
    maxUses?: number;
    resetTrigger?: 'combat' | 'day';
  } | null>(null);
  const addEntity = () => {
    if (!name.trim()) return;
    if (kind === 'aspect') updateCharacter((current) => addAspect(current, name, description));
    else
      updateCharacter((current) =>
        addSkill(current, {
          name,
          description,
          maxUses,
          resetTrigger,
          type: 'descriptive',
        }),
      );
    setName('');
    setDescription('');
    setMaxUses(1);
    setResetTrigger('combat');
  };
  const saveEdit = () => {
    if (!editing || !editing.name.trim()) return;
    updateCharacter((current) => {
      if (editing.kind === 'aspect')
        return updateAspect(current, editing.id, { name: editing.name, description: editing.description });
      const base = {
        name: editing.name,
        description: editing.description,
        maxUses: editing.maxUses ?? 0,
        resetTrigger: editing.resetTrigger ?? 'combat',
      };
      return updateSkill(current, editing.id, { ...base, type: 'descriptive' });
    });
    setEditing(null);
  };
  const editAspect = (item: Character['aspects'][number]) =>
    setEditing({ kind: 'aspect', id: item.id, name: item.name, description: item.description });
  const editSkill = (item: Character['skills'][number]) =>
    setEditing({
      kind: 'skill',
      id: item.id,
      name: item.name,
      description: item.description,
      maxUses: item.maxUses,
      resetTrigger: item.resetTrigger,
    });
  const racialAbilities = abilities.filter((entry) => entry.speciesId === character.profile.speciesId);
  return (
    <div className="abilities-layout">
      {racialAbilities.length > 0 && (
        <section className="panel">
          <div className="eyebrow">АДАПТАЦИИ ВИДА</div>
          <h2>Расовые способности</h2>
          <div className="entity-list">
            {racialAbilities.map((ability) => (
              <article className="entity-row ability-row" key={ability.id}>
                <div>
                  <strong>{ability.name}</strong>
                  <p>{ability.description}</p>
                  {ability.resources?.map((resource) => (
                    <div className="inspiration-count" key={resource.id}>
                      <span>{resource.name}</span>
                      <button
                        aria-label={`Уменьшить ${resource.name}`}
                        disabled={(character.speciesState[resource.id] ?? 0) <= 0}
                        onClick={() => updateCharacter((current) => adjustSpeciesResource(current, resource.id, -1))}
                      >
                        −
                      </button>
                      <b>{character.speciesState[resource.id] ?? 0}</b>
                      <button
                        aria-label={`Увеличить ${resource.name}`}
                        onClick={() => updateCharacter((current) => adjustSpeciesResource(current, resource.id, 1))}
                      >
                        ＋
                      </button>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="panel">
        <div className="eyebrow">ВООДУШЕВЛЕНИЕ</div>
        <h2>Вдохновение</h2>
        <div className="inspiration-row">
          {(
            [
              ['Общее', 'general', 20],
              ['Аспектное', 'aspect', 2],
            ] as const
          ).map(([label, key, max]) => (
            <div className="inspiration-count" key={key}>
              <button
                aria-label={`Уменьшить ${label}`}
                onClick={() => updateCharacter((current) => adjustInspiration(current, key, -1))}
              >
                −
              </button>
              <b>
                {character.inspiration[key]}
                <i> / {max}</i>
              </b>
              <button
                aria-label={`Увеличить ${label}`}
                onClick={() => updateCharacter((current) => adjustInspiration(current, key, 1))}
              >
                ＋
              </button>
            </div>
          ))}
        </div>
        <div className="command-row ability-commands">
          <button className="quiet-button" onClick={() => updateCharacter(endCombat)}>
            Бой завершён · восстановить боевые навыки
          </button>
          <button className="quiet-button" onClick={() => updateCharacter(startSession)}>
            Начало партии · аспектное = 2
          </button>
        </div>
      </section>
      <section className="panel">
        <div className="eyebrow">АСПЕКТЫ И НАВЫКИ</div>
        <h2>Добавить запись</h2>
        <div className="ability-editor">
          <label>
            Раздел
            <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              <option value="aspect">Аспект</option>
              <option value="skill">Навык</option>
            </select>
          </label>
          <label>
            Название
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Описание
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </label>
          {kind === 'skill' && (
            <>
              <label>
                Лимит применений
                <NumericInput
                  type="number"
                  min="0"
                  step="1"
                  value={maxUses}
                  onChange={(e) => setMaxUses(Math.max(0, Math.trunc(Number(e.target.value) || 0)))}
                />
              </label>
              <label>
                Восстановление
                <select value={resetTrigger} onChange={(e) => setResetTrigger(e.target.value as typeof resetTrigger)}>
                  <option value="combat">После боя</option>
                  <option value="day">После суток</option>
                </select>
              </label>
            </>
          )}
          <button className="primary-button" disabled={!name.trim()} onClick={addEntity}>
            Добавить <span>＋</span>
          </button>
        </div>
      </section>
      {editing && (
        <section className="panel">
          <div className="eyebrow">ИЗМЕНЕНИЕ · {editing.kind === 'aspect' ? 'АСПЕКТ' : 'НАВЫК'}</div>
          <h2>Редактировать</h2>
          <div className="ability-editor">
            <label>
              Название
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                autoFocus
              />
            </label>
            <label>
              Описание
              <textarea
                rows={3}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              />
            </label>
            {editing.kind === 'skill' && (
              <>
                <label>
                  Лимит применений
                  <NumericInput
                    type="number"
                    min="0"
                    step="1"
                    value={editing.maxUses ?? 0}
                    onChange={(e) =>
                      setEditing({ ...editing, maxUses: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
                    }
                  />
                </label>
                <label>
                  Восстановление
                  <select
                    value={editing.resetTrigger ?? 'combat'}
                    onChange={(e) => setEditing({ ...editing, resetTrigger: e.target.value as 'combat' | 'day' })}
                  >
                    <option value="combat">После боя</option>
                    <option value="day">После суток</option>
                  </select>
                </label>
              </>
            )}
            <div className="dialog-actions">
              <button className="quiet-button" onClick={() => setEditing(null)}>
                Отмена
              </button>
              <button className="primary-button" onClick={saveEdit} disabled={!editing.name.trim()}>
                Сохранить
              </button>
            </div>
          </div>
        </section>
      )}
      <section className="panel">
        <div className="eyebrow">АСПЕКТЫ · {character.aspects.length}</div>
        <h2>Аспекты</h2>
        {character.aspects.length === 0 ? (
          <p className="muted">Аспекты пока не добавлены.</p>
        ) : (
          <div className="entity-list">
            {character.aspects.map((aspect) => (
              <article className="entity-row ability-row" key={aspect.id}>
                <div>
                  <strong>{aspect.name}</strong>
                  <p>{aspect.description}</p>
                </div>
                <div className="item-actions">
                  <button className="text-action" onClick={() => editAspect(aspect)}>
                    Изменить
                  </button>
                  <button
                    className="text-action danger"
                    onClick={() => updateCharacter((current) => removeAspect(current, aspect.id))}
                  >
                    Удалить
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
      <section className="panel">
        <div className="eyebrow">НАВЫКИ · {character.skills.length}</div>
        <h2>Навыки</h2>
        {character.skills.length === 0 ? (
          <p className="muted">Навыки пока не добавлены.</p>
        ) : (
          <div className="entity-list">
            {character.skills.map((skill) => (
              <article className="entity-row ability-row" key={skill.id}>
                <div>
                  <strong>{skill.name}</strong>
                  <p>Описательный</p>
                  <p>{skill.description}</p>
                  <p>
                    {skill.remainingUses} / {skill.maxUses} применений ·{' '}
                    {skill.resetTrigger === 'combat' ? 'восстановление после боя' : 'восстановление после суток'}
                  </p>
                </div>
                <div className="item-actions">
                  <button
                    className="text-action"
                    disabled={skill.remainingUses === 0}
                    onClick={() => updateCharacter((current) => useSkill(current, skill.id))}
                  >
                    Использовать
                  </button>
                  <button className="text-action" onClick={() => editSkill(skill)}>
                    Изменить
                  </button>
                  <button
                    className="text-action danger"
                    onClick={() => updateCharacter((current) => removeSkill(current, skill.id))}
                  >
                    Удалить
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
import { NumericInput } from '../../shared/ui/NumericInput';
