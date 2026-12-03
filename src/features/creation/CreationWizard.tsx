import { useEffect, useState, type FormEvent } from 'react';
import type {
  Character,
  CreationOption,
  CreationSelectionRule,
  GeneDefinition,
  ImplantDefinition,
  SpeciesDefinition,
} from '../../domain/types';
import type { CharacterCreation, NeedsReport } from '../../application/commands';
import { isValidCreationSelection } from '../../domain/species/creation';
import { armorLevelTotal } from '../../domain/combat/armor';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { NumericInput } from '../../shared/ui/NumericInput';

const blankCreation = {
  name: '',
  age: '',
  speciesId: '',
  personality: '',
  backstory: '',
  selections: {} as Record<string, string[]>,
  removeGeneIds: [] as string[],
  replacementGeneIds: [] as string[],
};
type CreationForm = typeof blankCreation;

export function CreateScreen({
  onCreate,
  createCharacter,
  getNeeds,
  catalogs,
  onDirtyChange,
}: {
  onCreate: (character: Character) => Promise<boolean>;
  createCharacter: (input: CharacterCreation) => Character;
  getNeeds?: (character: Character) => NeedsReport;
  catalogs: {
    genes: readonly GeneDefinition[];
    implants: readonly ImplantDefinition[];
    species: readonly SpeciesDefinition[];
  };
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [form, setForm] = useState<CreationForm>(blankCreation);
  const [error, setError] = useState('');
  const [stepIndex, setStepIndex] = useState(0);
  const speciesSelected = catalogs.species.some((entry) => entry.id === form.speciesId && !entry.deprecated);
  const selectedSpecies = catalogs.species.find((entry) => entry.id === form.speciesId) ?? catalogs.species[0];
  const selectedGeneIds = [
    ...selectedSpecies.innateGeneIds,
    ...selectedSpecies.creationRules.flatMap((rule) =>
      (form.selections[rule.id] ?? []).flatMap(
        (optionId) =>
          rule.options
            .find((option) => option.id === optionId)
            ?.grants.flatMap((grant) => (grant.type === 'gene' ? [grant.id] : [])) ?? [],
      ),
    ),
  ].filter((id) => !form.removeGeneIds.includes(id));
  const removableGeneIds = [
    ...new Set([
      ...selectedSpecies.innateGeneIds,
      ...Object.values(form.selections)
        .flat()
        .flatMap((optionId) =>
          selectedSpecies.creationRules.flatMap(
            (rule) =>
              rule.options
                .find((option) => option.id === optionId)
                ?.grants.filter((grant) => grant.type === 'gene')
                .map((grant) => grant.id) ?? [],
          ),
        ),
    ]),
  ];
  const steps = [
    { id: 'species', title: 'Вид' },
    { id: 'profile', title: 'Профиль' },
    ...(selectedSpecies.innateGeneIds.length || selectedSpecies.innateImplantIds.length
      ? [{ id: 'organism', title: 'Организм' }]
      : []),
    ...(selectedSpecies.creationRules.length || selectedSpecies.unresolvedRules.length
      ? [{ id: 'choices', title: 'Решения вида' }]
      : []),
    { id: 'review', title: 'Итог' },
  ];
  const activeStep = steps[Math.min(stepIndex, steps.length - 1)];
  const personality = form.personality
    .split(',')
    .map((trait) => trait.trim())
    .filter(Boolean);
  const hasDraft = Boolean(
    form.name ||
    form.age ||
    form.personality ||
    form.backstory ||
    Object.values(form.selections).some((selection) => selection.length),
  );
  useEffect(() => {
    onDirtyChange(hasDraft);
  }, [hasDraft, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  useEffect(() => {
    if (!hasDraft) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [hasDraft]);
  const validateStep = () => {
    if (activeStep.id === 'profile') {
      if (!form.name.trim()) return 'Введите имя персонажа.';
      if (form.age && (!Number.isFinite(Number(form.age)) || Number(form.age) < 0))
        return 'Возраст должен быть неотрицательным числом.';
      if (personality.length !== 2 || new Set(personality).size !== 2) return 'Выберите две различные черты характера.';
    }
    if (activeStep.id === 'species' && !speciesSelected) return 'Выберите вид персонажа.';
    if (activeStep.id === 'choices') {
      for (const rule of selectedSpecies.creationRules) {
        const selected = (form.selections[rule.id] ?? []).filter(Boolean);
        const min = rule.minSelections ?? rule.count;
        const max = rule.maxSelections ?? rule.count;
        if (!isValidCreationSelection(rule, selected))
          return rule.wholeSetCompensationOptionId
            ? `Для правила «${rule.title}» выберите ${rule.count} вариантов или одну компенсацию за весь набор.`
            : `Для правила «${rule.title}» нужно выбрать от ${min} до ${max} вариантов.`;
        if (selected.some((optionId) => !rule.options.some((option) => option.id === optionId)))
          return `Проверьте выбор для правила «${rule.title}».`;
      }
      if (selectedSpecies.geneExchange) {
        const rule = selectedSpecies.geneExchange;
        if (form.removeGeneIds.length > rule.maxRemovals || form.removeGeneIds.length % rule.removalMultiple !== 0)
          return `Выберите чётное число генов для удаления, не более ${rule.maxRemovals}.`;
        if (
          form.replacementGeneIds.length !==
            (form.removeGeneIds.length / rule.removalMultiple) * rule.grantsPerMultiple ||
          form.replacementGeneIds.some((id) => !id)
        )
          return 'Выберите ген на замену для каждой пары удалённых генов.';
        if (
          new Set(form.removeGeneIds).size !== form.removeGeneIds.length ||
          new Set(form.replacementGeneIds).size !== form.replacementGeneIds.length
        )
          return 'Нельзя повторно выбрать один и тот же ген.';
      }
    }
    return '';
  };
  const goNext = () => {
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }
    try {
      const selections = Object.fromEntries(
        Object.entries(form.selections).map(([ruleId, values]) => [ruleId, values.filter(Boolean)]),
      );
      const character = createCharacter({
        speciesId: form.speciesId,
        name: form.name.trim(),
        age: form.age ? Number(form.age) : null,
        personality,
        backstory: form.backstory.trim(),
        selections,
        geneExchange: { removeGeneIds: form.removeGeneIds, addGeneIds: form.replacementGeneIds },
      });
      onDirtyChange(false);
      void onCreate(character).then((saved) => {
        if (!saved) {
          setError('Не удалось сохранить персонажа. Черновик остался на экране.');
          onDirtyChange(true);
        }
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось создать лист персонажа.');
    }
  };
  const field = (key: 'name' | 'age' | 'personality' | 'backstory', value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));
  const creationInput: CharacterCreation = {
    speciesId: form.speciesId,
    name: form.name.trim(),
    age: form.age ? Number(form.age) : null,
    personality,
    backstory: form.backstory.trim(),
    selections: Object.fromEntries(
      Object.entries(form.selections).map(([ruleId, values]) => [ruleId, values.filter(Boolean)]),
    ),
    geneExchange: { removeGeneIds: form.removeGeneIds, addGeneIds: form.replacementGeneIds },
  };
  const reviewCharacter = activeStep.id === 'review' && speciesSelected ? createCharacter(creationInput) : null;
  const previewNeeds = reviewCharacter && getNeeds ? getNeeds(reviewCharacter) : null;
  const setChoice = (ruleId: string, index: number, optionId: string) =>
    setForm((previous) => {
      const rule = selectedSpecies.creationRules.find((entry) => entry.id === ruleId);
      if (rule?.wholeSetCompensationOptionId === optionId)
        return { ...previous, selections: { ...previous.selections, [ruleId]: [optionId] } };
      const values = [...(previous.selections[ruleId] ?? [])];
      if (rule?.wholeSetCompensationOptionId)
        for (let current = 0; current < values.length; current += 1)
          if (values[current] === rule.wholeSetCompensationOptionId) values[current] = '';
      values[index] = optionId;
      return { ...previous, selections: { ...previous.selections, [ruleId]: values } };
    });
  return (
    <section className="panel create-panel">
      <div className="eyebrow">СОЗДАНИЕ ПЕРСОНАЖА{speciesSelected ? ` · ${selectedSpecies.name}` : ''}</div>
      <h2>Новый лист</h2>
      <p className="muted">
        Шаг {stepIndex + 1} из {steps.length} · {activeStep.title}
      </p>
      <form
        onSubmit={
          activeStep.id === 'review'
            ? submit
            : (event) => {
                event.preventDefault();
                goNext();
              }
        }
        className="form-grid"
      >
        {activeStep.id === 'species' && (
          <label>
            Вид персонажа
            <SearchableSelect
              label="Вид персонажа"
              value={form.speciesId}
              onChange={(speciesId) => {
                setError('');
                setStepIndex(0);
                setForm((previous) => ({
                  ...previous,
                  speciesId,
                  selections: {},
                  removeGeneIds: [],
                  replacementGeneIds: [],
                  personality: '',
                }));
              }}
              items={catalogs.species
                .filter((entry) => !entry.deprecated)
                .map((entry) => ({
                  id: entry.id,
                  label: entry.name,
                  description: entry.description,
                }))}
            />
          </label>
        )}
        {activeStep.id === 'profile' && (
          <>
            <label>
              Имя персонажа
              <input autoFocus value={form.name} onChange={(event) => field('name', event.target.value)} />
            </label>
            <label>
              Возраст
              <NumericInput
                type="number"
                min="0"
                value={form.age}
                onChange={(event) => field('age', event.target.value)}
                placeholder="Не указан"
              />
            </label>
            <label>
              Черты характера <small>Выберите две разные черты ({personality.length}/2)</small>
              <SearchableSelect
                label="Выбрать черту характера"
                value=""
                onChange={(trait) => {
                  if (!personality.includes(trait)) field('personality', [...personality, trait].join(', '));
                }}
                items={selectedSpecies.personalityTraits
                  .filter((trait) => !personality.includes(trait))
                  .map((trait) => ({ id: trait, label: trait }))}
              />
              <div className="creation-traits">
                {personality.map((trait) => (
                  <button
                    type="button"
                    className="quiet-button"
                    key={trait}
                    onClick={() => field('personality', personality.filter((entry) => entry !== trait).join(', '))}
                  >
                    {trait} ×
                  </button>
                ))}
              </div>
            </label>
            <label>
              Краткая предыстория
              <textarea
                rows={3}
                value={form.backstory}
                onChange={(event) => field('backstory', event.target.value)}
                placeholder="Короткое описание персонажа"
              />
            </label>
          </>
        )}
        {activeStep.id === 'organism' && (
          <>
            <h3>Врождённые модификации</h3>
            <div className="entity-list">
              {selectedSpecies.innateGeneIds.map((id) => {
                const gene = catalogs.genes.find((entry) => entry.id === id);
                return (
                  <article className="entity-row" key={id}>
                    <div>
                      <strong>{gene?.name ?? id}</strong>
                      <p>{gene?.description}</p>
                    </div>
                  </article>
                );
              })}
              {selectedSpecies.innateImplantIds.map((id) => {
                const implant = catalogs.implants.find((entry) => entry.id === id);
                return (
                  <article className="entity-row" key={id}>
                    <div>
                      <strong>{implant?.name ?? id}</strong>
                      <p>{implant?.description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
        {activeStep.id === 'choices' && (
          <>
            {selectedSpecies.geneExchange && (
              <section className="creation-rule">
                <h3>Обмен генов</h3>
                <p>
                  Удалите чётное число генов, не более {selectedSpecies.geneExchange.maxRemovals}; за каждые{' '}
                  {selectedSpecies.geneExchange.removalMultiple} удалённых выберите один ген.
                </p>
                <label>
                  Гены для удаления
                  <div className="creation-check-list">
                    {removableGeneIds.map((geneId) => (
                      <label key={geneId} className="check-label">
                        <input
                          type="checkbox"
                          checked={form.removeGeneIds.includes(geneId)}
                          disabled={
                            !form.removeGeneIds.includes(geneId) &&
                            form.removeGeneIds.length >= selectedSpecies.geneExchange!.maxRemovals
                          }
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              removeGeneIds: event.target.checked
                                ? [...current.removeGeneIds, geneId]
                                : current.removeGeneIds.filter((id) => id !== geneId),
                              replacementGeneIds: [],
                            }))
                          }
                        />
                        {catalogs.genes.find((gene) => gene.id === geneId)?.name ?? geneId}
                      </label>
                    ))}
                  </div>
                </label>
                {form.removeGeneIds.length % selectedSpecies.geneExchange.removalMultiple !== 0 && (
                  <p role="alert">Количество удаляемых генов должно быть чётным.</p>
                )}
                <fieldset className="creation-check-list">
                  <legend>
                    Гены на замену ({form.replacementGeneIds.length}/
                    {Math.floor(form.removeGeneIds.length / selectedSpecies.geneExchange.removalMultiple)})
                  </legend>
                  {catalogs.genes
                    .filter(
                      (gene) =>
                        !gene.deprecated &&
                        (!selectedGeneIds.includes(gene.id) || form.replacementGeneIds.includes(gene.id)),
                    )
                    .map((gene) => {
                      const max =
                        Math.floor(form.removeGeneIds.length / selectedSpecies.geneExchange!.removalMultiple) *
                        selectedSpecies.geneExchange!.grantsPerMultiple;
                      return (
                        <label key={gene.id} className="check-label">
                          <input
                            type="checkbox"
                            checked={form.replacementGeneIds.includes(gene.id)}
                            disabled={
                              !form.replacementGeneIds.includes(gene.id) && form.replacementGeneIds.length >= max
                            }
                            onChange={(event) =>
                              setForm((current) => ({
                                ...current,
                                replacementGeneIds: event.target.checked
                                  ? [...current.replacementGeneIds, gene.id]
                                  : current.replacementGeneIds.filter((id) => id !== gene.id),
                              }))
                            }
                          />
                          <span>
                            <strong>{gene.name}</strong>
                            <small>{gene.description}</small>
                          </span>
                        </label>
                      );
                    })}
                </fieldset>
              </section>
            )}
            {selectedSpecies.creationRules.map((rule) => (
              <CreationRuleEditor
                key={rule.id}
                rule={rule}
                selected={form.selections[rule.id] ?? []}
                genes={catalogs.genes}
                implants={catalogs.implants}
                onChange={(index, optionId) => setChoice(rule.id, index, optionId)}
              />
            ))}
            {selectedSpecies.unresolvedRules.map((rule) => (
              <div className="warning-note" key={rule.id}>
                <strong>Требует уточнения ({rule.questionId})</strong>
                <p>{rule.text}</p>
              </div>
            ))}
          </>
        )}
        {activeStep.id === 'review' && (
          <>
            {reviewCharacter?.profile && reviewCharacter.health && (
              <>
                <section className="creation-preview-profile">
                  <h3>{reviewCharacter.profile.name || 'Персонаж без имени'}</h3>
                  <p>
                    {selectedSpecies.name} ·{' '}
                    {reviewCharacter.profile.age === null ? 'возраст не указан' : `${reviewCharacter.profile.age} лет`}
                  </p>
                  <p>{reviewCharacter.profile.personality.join(', ')}</p>
                  {reviewCharacter.profile.backstory && <p>{reviewCharacter.profile.backstory}</p>}
                  <p>
                    Здоровье: {reviewCharacter.health.currentHp}/{reviewCharacter.health.maxHp} HP · Броня:{' '}
                    {armorLevelTotal(
                      reviewCharacter,
                      previewNeeds?.breakdown.naturalArmorLevel?.value ?? reviewCharacter.armorLevel,
                    )}{' '}
                    · Скорость: {previewNeeds?.breakdown.movementSpeed?.value ?? 6} · Потребность:{' '}
                    {previewNeeds?.needs.calories ?? '—'} ккал, {previewNeeds?.needs.elementsG ?? '—'} г элементов,{' '}
                    {previewNeeds?.needs.stabilitMg ?? '—'} мг Стабилита в сутки
                  </p>
                  <p>
                    Стартовые запасы: {reviewCharacter.resources.calories} ккал · {reviewCharacter.resources.elementsG}{' '}
                    г элементов · {reviewCharacter.resources.stabilitMg} мг Стабилита · {reviewCharacter.trits} TR
                  </p>
                </section>
                <div className="entity-list">
                  <section>
                    <h3>Гены</h3>
                    {reviewCharacter.geneIds.map((id) => (
                      <p key={id}>{catalogs.genes.find((entry) => entry.id === id)?.name ?? id}</p>
                    ))}
                  </section>
                  <section>
                    <h3>Импланты</h3>
                    {reviewCharacter.implants.map(({ definitionId }) => (
                      <p key={definitionId}>
                        {catalogs.implants.find((entry) => entry.id === definitionId)?.name ?? definitionId}
                      </p>
                    ))}
                  </section>
                </div>
              </>
            )}
            {selectedSpecies.unresolvedRules.map((rule) => (
              <div className="warning-note" key={rule.id}>
                <strong>Открытый вопрос {rule.questionId}</strong>
                <p>{rule.text}</p>
              </div>
            ))}
          </>
        )}
        {error && (
          <div className="error-note" role="alert">
            {error}
          </div>
        )}
        <div className="dialog-actions">
          {stepIndex > 0 && (
            <button
              className="quiet-button"
              type="button"
              onClick={() => {
                setError('');
                setStepIndex((current) => current - 1);
              }}
            >
              Назад
            </button>
          )}
          {activeStep.id === 'review' ? (
            <button className="primary-button" type="submit">
              Создать персонажа <span>→</span>
            </button>
          ) : (
            <button className="primary-button" type="submit">
              Продолжить <span>→</span>
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

function CreationRuleEditor({
  rule,
  selected,
  genes,
  implants,
  onChange,
}: {
  rule: CreationSelectionRule;
  selected: string[];
  genes: readonly GeneDefinition[];
  implants: readonly ImplantDefinition[];
  onChange: (index: number, optionId: string) => void;
}) {
  const slotCount =
    rule.wholeSetCompensationOptionId && selected.length === 1 && selected[0] === rule.wholeSetCompensationOptionId
      ? 1
      : (rule.maxSelections ?? rule.count);
  const optionDetails = (option: CreationOption) => {
    if (option.description) return option.description;
    return option.grants
      .map((grant) => {
        if (grant.type === 'gene') return genes.find((entry) => entry.id === grant.id)?.description ?? grant.id;
        if (grant.type === 'implant') return implants.find((entry) => entry.id === grant.id)?.description ?? grant.id;
        if (grant.type === 'trits') return `Компенсация ${grant.amount} TR`;
        if (grant.type === 'resource')
          return Object.entries(grant.values)
            .map(([key, value]) => `${value} ${key}`)
            .join(', ');
        return `Начальный ресурс: ${grant.id} × ${grant.amount}`;
      })
      .join(' · ');
  };
  return (
    <fieldset>
      <legend>
        {rule.title} ·{' '}
        {rule.id === 'neurocomputer-choice'
          ? 'нейрокомпьютер можно установить или пропустить'
          : rule.wholeSetCompensationOptionId
            ? `выберите ${rule.count} вариантов или одну компенсацию за весь набор`
            : `выберите ${rule.minSelections ?? rule.count}–${rule.maxSelections ?? rule.count}`}
      </legend>
      {rule.description && <p className="muted">{rule.description}</p>}
      {rule.id === 'neurocomputer-choice' ? (
        <label className="check-label">
          <input
            type="checkbox"
            checked={selected.includes(rule.options[0]?.id ?? '')}
            onChange={(event) => onChange(0, event.target.checked ? (rule.options[0]?.id ?? '') : '')}
          />
          Установить нейрокомпьютер
        </label>
      ) : (
        Array.from({ length: slotCount }, (_, index) => (
          <SearchableSelect
            key={`${rule.id}-${index}`}
            label={`${rule.title}, выбор ${index + 1}`}
            value={selected[index] ?? ''}
            onChange={(value) => onChange(index, value)}
            items={rule.options
              .filter(
                (option) =>
                  !option.deprecated &&
                  !option.grants.some(
                    (grant) =>
                      (grant.type === 'gene' && genes.find((entry) => entry.id === grant.id)?.deprecated) ||
                      (grant.type === 'implant' && implants.find((entry) => entry.id === grant.id)?.deprecated),
                  ),
              )
              .map((option) => ({
                id: option.id,
                label: option.label,
                description: optionDetails(option),
                category: option.grants
                  .map(
                    (grant) =>
                      ({
                        gene: 'Генетическая модификация',
                        implant: 'Киберимплант',
                        trits: 'Компенсация TR',
                        resource: 'Ресурс',
                        speciesState: 'Расовый ресурс',
                      })[grant.type],
                  )
                  .join(', '),
              }))}
          />
        ))
      )}
    </fieldset>
  );
}
