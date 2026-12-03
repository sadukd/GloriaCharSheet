import { useState } from 'react';
import type {
  AbilityDefinition,
  Character,
  GeneCombination,
  GeneDefinition,
  ImplantDefinition,
  StatDefinition,
  Symbiote,
} from '../../domain/types';
import {
  addGene,
  addImplant,
  removeGeneAt,
  removeImplant,
  addSymbiote,
  removeSymbiote,
  updateSymbiote,
  setImplantDisabled,
  type NeedsReport,
} from '../../application/commands';
import { resolveImplantActivity } from '../../domain/effects/engine';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';

const amount = (value: number, unit: string) => `${value} ${unit}`;
type SymbioteDraft = Omit<Symbiote, 'id' | 'dailyCalories' | 'dailyElementsG'> & {
  dailyCalories: string;
  dailyElementsG: string;
};
const emptySymbioteDraft = (): SymbioteDraft => ({
  name: '',
  description: '',
  dailyCalories: '0',
  dailyElementsG: '0',
});

export function OrganismScreen({
  character,
  updateCharacter,
  genes,
  implants,
  geneCombinations,
  statRegistry,
  abilities,
  species,
  getNeeds,
}: {
  character: Character;
  updateCharacter: (fn: (current: Character) => Character) => void;
  genes: readonly GeneDefinition[];
  implants: readonly ImplantDefinition[];
  geneCombinations: readonly GeneCombination[];
  statRegistry: readonly StatDefinition[];
  abilities: readonly AbilityDefinition[];
  species: { id: string; abilityIds: readonly string[] }[];
  getNeeds: (character: Character) => NeedsReport;
}) {
  const [geneChoice, setGeneChoice] = useState('');
  const [implantChoice, setImplantChoice] = useState('');
  const [symbioteDraft, setSymbioteDraft] = useState<SymbioteDraft | null>(null);
  const [editingSymbioteId, setEditingSymbioteId] = useState<string | null>(null);
  const [symbioteError, setSymbioteError] = useState('');
  const states = resolveImplantActivity(character, [...implants]);
  const presentGenes = new Set(character.geneIds);
  const activeCombinations = geneCombinations.filter(
    (combination) =>
      combination.requiredAll.every((id) => presentGenes.has(id)) &&
      (!combination.requiredAny || combination.requiredAny.some((id) => presentGenes.has(id))),
  );
  const report = getNeeds(character);
  const saveSymbiote = () => {
    if (!symbioteDraft?.name.trim()) {
      setSymbioteError('Укажите название симбиота.');
      return;
    }
    const input = {
      ...symbioteDraft,
      dailyCalories: Number(symbioteDraft.dailyCalories),
      dailyElementsG: Number(symbioteDraft.dailyElementsG),
    };
    if (
      !Number.isFinite(input.dailyCalories) ||
      input.dailyCalories < 0 ||
      !Number.isFinite(input.dailyElementsG) ||
      input.dailyElementsG < 0
    ) {
      setSymbioteError('Расход должен быть конечным неотрицательным числом.');
      return;
    }
    updateCharacter((current) =>
      editingSymbioteId ? updateSymbiote(current, editingSymbioteId, input) : addSymbiote(current, input),
    );
    setSymbioteDraft(null);
    setEditingSymbioteId(null);
    setSymbioteError('');
  };
  const cancelSymbioteDraft = () => {
    setSymbioteDraft(null);
    setEditingSymbioteId(null);
    setSymbioteError('');
  };
  const speciesAbilities =
    species
      .find((entry) => entry.id === character.profile.speciesId)
      ?.abilityIds.map((id) => abilities.find((ability) => ability.id === id))
      .filter((ability): ability is AbilityDefinition => Boolean(ability)) ?? [];
  const confirmRemoveImplant = (instance: Character['implants'][number]) => {
    const affected = character.implants.filter(
      (entry) =>
        entry.id !== instance.id &&
        implants
          .find((definition) => definition.id === entry.definitionId)
          ?.dependencies.includes(instance.definitionId),
    );
    if (
      affected.length &&
      !window.confirm(
        `Удалить этот имплант? Зависимые импланты будут заблокированы: ${affected.map((entry) => implants.find((definition) => definition.id === entry.definitionId)?.name ?? entry.definitionId).join(', ')}.`,
      )
    )
      return;
    updateCharacter((current) => removeImplant(current, instance.id));
  };
  return (
    <div className="organism-layout">
      <section className="panel">
        <div className="eyebrow">РАСОВЫЕ СПОСОБНОСТИ</div>
        <h2>Особенности вида</h2>
        {speciesAbilities.length ? (
          <div className="entity-list">
            {speciesAbilities.map((ability) => (
              <article className="entity-row" key={ability.id}>
                <div>
                  <strong>{ability.name}</strong>
                  <p>{ability.description}</p>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <p className="muted">Для этого вида отдельные способности не указаны.</p>
        )}
      </section>
      <section className="panel">
        <div className="eyebrow">ГЕНЕТИКА · {character.geneIds.length} УСТАНОВЛЕНО</div>
        <h2>Гены</h2>
        <p className="muted">Гены не отключаются. Удаление разрешено, в том числе для базовых генов вида.</p>
        <div className="catalog-add">
          <SearchableSelect
            label="Добавить ген"
            value={geneChoice}
            onChange={setGeneChoice}
            items={genes
              .filter((gene) => !gene.deprecated && !presentGenes.has(gene.id))
              .map((gene) => ({
                id: gene.id,
                label: gene.name,
                description: gene.description,
                category: gene.category,
              }))}
          />
          <button
            className="quiet-button"
            disabled={!geneChoice}
            onClick={() => {
              updateCharacter((current) => addGene(current, geneChoice, genes));
              setGeneChoice('');
            }}
          >
            Добавить
          </button>
        </div>
        <div className="entity-list">
          {character.geneIds.map((id, index) => {
            const gene = genes.find((entry) => entry.id === id);
            return (
              <article className="entity-row" key={`${id}-${index}`}>
                <div>
                  <strong>{gene?.name ?? `Неизвестный ген (${id})`}</strong>
                  <p>{gene?.description ?? 'Определение отсутствует в установленном каталоге.'}</p>
                </div>
                <button
                  className="text-action"
                  onClick={() => updateCharacter((current) => removeGeneAt(current, index))}
                >
                  Удалить
                </button>
              </article>
            );
          })}
        </div>
        <div className="combination-list">
          <h3>Сочетания генов</h3>
          {activeCombinations.length ? (
            activeCombinations.map((entry) => (
              <article key={entry.id}>
                <strong>{entry.name}</strong>
                <p>{entry.description}</p>
              </article>
            ))
          ) : (
            <p className="muted">Активных сочетаний пока нет.</p>
          )}
        </div>
      </section>
      <section className="panel">
        <div className="eyebrow">КИБЕРИМПЛАНТЫ · {character.implants.length} УСТАНОВЛЕНО</div>
        <h2>Импланты</h2>
        <p className="muted">
          Установленные импланты можно включать и отключать в любое время. Отключённые импланты не расходуют Стабилит;
          активность зависимых имплантов рассчитывается автоматически.
        </p>
        <div className="catalog-add">
          <SearchableSelect
            label="Добавить имплант"
            value={implantChoice}
            onChange={setImplantChoice}
            items={implants
              .filter(
                (definition) =>
                  !definition.deprecated &&
                  !character.implants.some((instance) => instance.definitionId === definition.id),
              )
              .map((definition) => ({
                id: definition.id,
                label: definition.name,
                description: definition.description,
                category: `${definition.category} · ${definition.dailyStabilitMg} мг/сут`,
              }))}
          />
          <button
            className="quiet-button"
            disabled={!implantChoice}
            onClick={() => {
              updateCharacter((current) => addImplant(current, implantChoice, implants));
              setImplantChoice('');
            }}
          >
            Установить
          </button>
        </div>
        <div className="entity-list">
          {character.implants.map((instance) => {
            const definition = implants.find((entry) => entry.id === instance.definitionId);
            const state = states.find((entry) => entry.instanceId === instance.id);
            return (
              <article className="entity-row implant-row" key={instance.id}>
                <div>
                  <strong>{definition?.name ?? `Неизвестный имплант (${instance.definitionId})`}</strong>
                  <p>{definition?.description ?? 'Определение отсутствует в установленном каталоге.'}</p>
                  <span className={state?.active ? 'status-pill good' : 'status-pill'}>
                    {instance.disabled
                      ? 'Отключён вручную'
                      : state?.missingDependencies.length
                        ? `Зависимость: ${state.missingDependencies.map((id) => implants.find((item) => item.id === id)?.name ?? id).join(', ')}`
                        : 'Активен'}{' '}
                    ·{' '}
                    {definition?.dailyStabilitMg === null
                      ? 'стоимость уточняется'
                      : `${definition?.dailyStabilitMg ?? 0} мг/сут`}
                  </span>
                </div>
                <div className="item-actions">
                  <button
                    className="text-action"
                    onClick={() =>
                      updateCharacter((current) => setImplantDisabled(current, instance.id, !instance.disabled))
                    }
                  >
                    {instance.disabled ? 'Включить' : 'Отключить'}
                  </button>
                  <button className="text-action danger" onClick={() => confirmRemoveImplant(instance)}>
                    Удалить
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
      <section className="panel">
        <div className="eyebrow">ЖИВЫЕ УЛУЧШЕНИЯ · {character.symbiotes.length}</div>
        <h2>Симбиоты</h2>
        <p className="muted">
          Живые организмы с описательными способностями. Расходы калорий и элементов учитываются в суточной потребности;
          Стабилит не расходуется.
        </p>
        <div className="entity-list">
          {character.symbiotes.map((entry) => (
            <article className="entity-row" key={entry.id}>
              <div>
                <strong>{entry.name}</strong>
                <p>{entry.description}</p>
                <span className="status-pill">
                  {entry.dailyCalories} ккал/сут · {entry.dailyElementsG} г элементов/сут
                </span>
              </div>
              <div className="item-actions">
                <button
                  className="text-action"
                  onClick={() => {
                    setEditingSymbioteId(entry.id);
                    setSymbioteError('');
                    setSymbioteDraft({
                      name: entry.name,
                      description: entry.description,
                      dailyCalories: String(entry.dailyCalories),
                      dailyElementsG: String(entry.dailyElementsG),
                    });
                  }}
                >
                  Изменить
                </button>
                <button
                  className="text-action danger"
                  onClick={() => updateCharacter((current) => removeSymbiote(current, entry.id))}
                >
                  Удалить
                </button>
              </div>
            </article>
          ))}
        </div>
        {!symbioteDraft && (
          <button
            className="primary-button"
            onClick={() => {
              setEditingSymbioteId(null);
              setSymbioteError('');
              setSymbioteDraft(emptySymbioteDraft());
            }}
          >
            Добавить симбиота <span>＋</span>
          </button>
        )}
      </section>
      {symbioteDraft && (
        <section className="panel">
          <div className="eyebrow">РЕДАКТОР СИМБИОТА</div>
          <h2>{editingSymbioteId ? 'Изменить симбиота' : 'Новый симбиот'}</h2>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              saveSymbiote();
            }}
          >
            <div className="item-editor">
              <label>
                Название
                <input
                  autoFocus
                  required
                  value={symbioteDraft.name}
                  onChange={(event) => setSymbioteDraft({ ...symbioteDraft, name: event.target.value })}
                />
              </label>
              <label>
                Способность / описание
                <textarea
                  rows={2}
                  value={symbioteDraft.description}
                  onChange={(event) => setSymbioteDraft({ ...symbioteDraft, description: event.target.value })}
                />
              </label>
              <label>
                Калории в сутки
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={symbioteDraft.dailyCalories}
                  onChange={(event) => setSymbioteDraft({ ...symbioteDraft, dailyCalories: event.target.value })}
                />
              </label>
              <label>
                Элементы, г/сутки
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={symbioteDraft.dailyElementsG}
                  onChange={(event) => setSymbioteDraft({ ...symbioteDraft, dailyElementsG: event.target.value })}
                />
              </label>
            </div>
            {symbioteError && (
              <p className="error-note" role="alert">
                {symbioteError}
              </p>
            )}
            <div className="dialog-actions">
              <button className="quiet-button" type="button" onClick={cancelSymbioteDraft}>
                Отмена
              </button>
              <button className="primary-button" type="submit">
                Сохранить
              </button>
            </div>
          </form>
        </section>
      )}
      <section className="panel calculation-panel">
        <div className="eyebrow">ПРОСЛЕЖИВАЕМОСТЬ РАСЧЁТА</div>
        <h2>Суточные потребности</h2>
        <div className="calculation-total">
          <span>Калории</span>
          <b>{amount(report.needs.calories, 'ккал/сут')}</b>
        </div>
        <div className="calculation-total">
          <span>Элементы</span>
          <b>{amount(report.needs.elementsG, 'г/сут')}</b>
        </div>
        <div className="calculation-total">
          <span>Стабилит</span>
          <b>{amount(report.needs.stabilitMg, 'мг/сут')}</b>
        </div>
        <details>
          <summary>Показать источники</summary>
          {Object.values(report.breakdown).map((result) => (
            <div className="breakdown" key={result.statId}>
              <b>
                {statRegistry.find((stat) => stat.id === result.statId)?.name ?? result.statId}: {result.value}
              </b>
              {result.sources.length ? (
                result.sources.map((source) => (
                  <span key={source.id}>
                    {source.label}: {source.operation === 'add' && source.amount > 0 ? '+' : ''}
                    {source.amount} ({source.operation})
                  </span>
                ))
              ) : (
                <span>Базовое значение</span>
              )}
            </div>
          ))}
        </details>
        {report.warnings.length > 0 && <div className="warning-note">{report.warnings.join(' ')}</div>}
      </section>
    </div>
  );
}
