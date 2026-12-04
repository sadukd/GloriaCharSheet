import { useState } from 'react';
import type { Character, Item, StatDefinition, Trait } from '../../domain/types';
import {
  adjustStackQuantity,
  fireWeapon,
  reloadWeapon,
  saveItem,
  type ConsumeResult,
  type NeedsReport,
} from '../../application/commands';
import { deriveItemStats } from '../../domain/effects/engine';
import { inventoryStatus } from '../../domain/inventory/capacity';
import { NumericInput } from '../../shared/ui/NumericInput';

const itemTypeLabel = (item: Item) =>
  ({ weapon: 'Оружие', armor: 'Броня', equipment: 'Экипировка', consumable: 'Расходник', misc: 'Прочее' })[item.type];
function itemStatSummary(item: Item) {
  if (item.type === 'weapon')
    return [
      `ББ ${item.armorPenetration}`,
      ...(item.ammo && item.ammo.max > 0 && item.ranges?.length ? [`дистанции: ${item.ranges.join(' / ')}`] : []),
      ...(item.ammo && item.ammo.max > 0
        ? [`боеприпасы ${item.ammo.current}/${item.ammo.max}${item.ammo.type ? ` · ${item.ammo.type}` : ''}`]
        : []),
    ].join(' · ');
  if (item.type === 'armor')
    return [`уровень ${item.armorLevel}`, `прочность +${item.maxDurability} к общему максимуму`].join(' · ');
  if (item.type === 'equipment')
    return `слоты S/M/L: ${item.providedSlots.S}/${item.providedSlots.M}/${item.providedSlots.L}`;
  return '';
}

const newItem = (type: Item['type']): Item => {
  const base = { id: crypto.randomUUID(), name: '', description: '', size: null, location: 'slotless' as const };
  return type === 'weapon'
    ? { ...base, type, size: 'S', location: 'stored', armorPenetration: 0, ranges: [] }
    : type === 'armor'
      ? { ...base, type, armorLevel: 0, durability: 0, maxDurability: 0 }
      : type === 'equipment'
        ? { ...base, type, providedSlots: { S: 0, M: 0, L: 0 } }
        : type === 'consumable'
          ? { ...base, type, size: 'S', location: 'stored', resources: { calories: 0, elementsG: 0, stabilitMg: 0 } }
          : { ...base, type, size: 'S', location: 'stored', quantity: 1 };
};
export function InventoryScreen({
  character,
  updateCharacter,
  statRegistry,
  getNeeds,
  setItemEquipped,
  consumeItem,
  removeItem,
}: {
  character: Character;
  updateCharacter: (fn: (current: Character) => Character) => void;
  statRegistry: readonly StatDefinition[];
  getNeeds: (character: Character) => NeedsReport;
  setItemEquipped: (character: Character, itemId: string, equipped: boolean) => Character;
  consumeItem: (character: Character, itemId: string) => ConsumeResult;
  removeItem: (character: Character, itemId: string) => Character;
}) {
  const [draft, setDraft] = useState<Item | null>(null);
  const [choosingType, setChoosingType] = useState(false);
  const [newDraft, setNewDraft] = useState(false);
  const [rangeText, setRangeText] = useState('');
  const [draftError, setDraftError] = useState('');
  const slotEffects = getNeeds(character).breakdown;
  const status = inventoryStatus(character, [...statRegistry], {
    S: slotEffects.slotsS?.value ?? 0,
    M: slotEffects.slotsM?.value ?? 0,
    L: slotEffects.slotsL?.value ?? 0,
  });
  const capacityWarnings = (['slotsS', 'slotsM', 'slotsL'] as const).flatMap((statId) => {
    const result = slotEffects[statId];
    if (!result?.warnings.length) return [];
    const label = statRegistry.find((stat) => stat.id === statId)?.name ?? statId;
    return result.warnings.map((warning) => `${label}: ${warning}`);
  });
  const patchDraft = (patch: Partial<Item>) =>
    setDraft((current) => (current ? ({ ...current, ...patch } as Item) : current));
  const saveDraft = () => {
    if (!draft?.name.trim()) {
      setDraftError('Укажите название предмета.');
      return;
    }
    if (newDraft && draft.type === 'weapon' && draft.ammo && draft.ammo.max > 0 && !draft.ammo.type?.trim()) {
      setDraftError('Укажите тип патронов.');
      return;
    }
    let savedDraft = draft;
    if (draft.type === 'weapon') {
      const parts = rangeText.trim() ? rangeText.split('-').map((part) => part.trim()) : [];
      const ranges = parts.map(Number);
      const usesAmmo = Boolean(draft.ammo && draft.ammo.max > 0);
      if (usesAmmo && (parts.some((part) => !part) || ranges.some((range) => !Number.isFinite(range) || range < 0))) {
        setDraftError('Укажите дистанции числами через дефис, например 10-12-14.');
        return;
      }
      savedDraft = {
        ...draft,
        ranges: usesAmmo ? ranges : undefined,
        size: draft.size ?? 'S',
        location: 'stored',
        ...(newDraft && draft.ammo ? { ammo: { ...draft.ammo, current: draft.ammo.max } } : {}),
      };
    } else if (draft.type === 'armor' && newDraft) {
      savedDraft = { ...draft, durability: draft.maxDurability };
    }
    setDraftError('');
    updateCharacter((current) => saveItem(current, savedDraft));
    setDraft(null);
    setNewDraft(false);
  };
  const consume = (item: Extract<Item, { type: 'consumable' }>) => {
    if ((item.quantity ?? 1) === 0) return;
    const result = consumeItem(character, item.id);
    if (!result.success) {
      window.alert(result.reason);
      return;
    }
    updateCharacter(() => result.character);
  };
  const reload = (item: Extract<Item, { type: 'weapon' }>) => {
    const result = reloadWeapon(character, item.id);
    if (!result.success) {
      window.alert(result.reason);
      return;
    }
    updateCharacter(() => result.character);
  };
  const deleteItem = (item: Item) => updateCharacter((current) => removeItem(current, item.id));
  const groups = [
    { title: 'Надето', filter: (item: Item) => item.location === 'equipped' },
    { title: 'В инвентаре', filter: (item: Item) => item.location === 'stored' && item.size !== null },
    { title: 'Без слота', filter: (item: Item) => item.location === 'slotless' },
  ];
  return (
    <div className="inventory-layout">
      <section className="panel">
        <div className="eyebrow">ВМЕСТИМОСТЬ</div>
        <h2>Слоты и предметы</h2>
        <div className="slot-grid">
          {(['S', 'M', 'L'] as const).map((size) => (
            <div className="slot-count" key={size}>
              <span>{size}</span>
              <b>
                {status.occupied[size]}
                <i> / {status.capacity[size]}</i>
              </b>
            </div>
          ))}
        </div>
        {status.overflow.length > 0 && (
          <div className="warning-note">
            Переполнение: {status.overflow.map((entry) => `${entry.size}: +${entry.by}`).join(', ')}. Предметы
            сохранены.
          </div>
        )}
        {capacityWarnings.length > 0 && (
          <div className="warning-note" role="status">
            {capacityWarnings.join(' ')}
          </div>
        )}
        <button className="primary-button" onClick={() => setChoosingType(true)}>
          Добавить предмет <span>＋</span>
        </button>
      </section>
      {choosingType && (
        <section className="panel">
          <div className="eyebrow">НОВЫЙ ПРЕДМЕТ</div>
          <h2>Сначала выберите тип</h2>
          <div className="item-type-choices">
            {(
              [
                ['weapon', 'Оружие'],
                ['armor', 'Броня'],
                ['equipment', 'Экипировка'],
                ['consumable', 'Расходник'],
                ['misc', 'Прочее'],
              ] as const
            ).map(([type, label]) => (
              <button
                key={type}
                className="quiet-button"
                onClick={() => {
                  setDraft(newItem(type));
                  setRangeText('');
                  setDraftError('');
                  setNewDraft(true);
                  setChoosingType(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <button className="text-action" onClick={() => setChoosingType(false)}>
            Отмена
          </button>
        </section>
      )}
      {draft && (
        <section className="panel">
          <div className="eyebrow">РЕДАКТОР ПРЕДМЕТА</div>
          <h2>Новый предмет</h2>
          <div className="item-editor">
            <label>
              Название
              <input value={draft.name} onChange={(e) => patchDraft({ name: e.target.value })} autoFocus />
            </label>
            <label>
              Описание
              <textarea
                value={draft.description}
                onChange={(e) => patchDraft({ description: e.target.value })}
                rows={2}
              />
            </label>
            {(draft.type === 'weapon' || draft.type === 'consumable' || draft.type === 'misc') && (
              <label>
                Размер предмета
                <select
                  value={draft.size ?? ''}
                  onChange={(e) => {
                    const size = (e.target.value || null) as Item['size'];
                    patchDraft({ size, location: size === null ? 'slotless' : 'stored' });
                  }}
                >
                  {draft.type !== 'weapon' && <option value="">Без размера</option>}
                  <option value="S">S</option>
                  <option value="M">M</option>
                  <option value="L">L</option>
                </select>
              </label>
            )}
            {(draft.type === 'consumable' || draft.type === 'misc') && (
              <label>
                Количество
                <NumericInput
                  type="number"
                  min="0"
                  step="1"
                  value={draft.quantity ?? 1}
                  onChange={(e) => patchDraft({ quantity: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })}
                />
              </label>
            )}
            {draft.type !== 'weapon' && (
              <label>
                Размещение
                <select
                  value={draft.location}
                  onChange={(e) => {
                    const location = e.target.value as Item['location'];
                    patchDraft({
                      location,
                      size:
                        draft.type === 'armor' || draft.type === 'equipment'
                          ? null
                          : location === 'slotless'
                            ? null
                            : (draft.size ?? 'S'),
                    });
                  }}
                >
                  {draft.type === 'armor' || draft.type === 'equipment' ? (
                    <>
                      <option value="slotless">Без слота</option>
                      <option value="equipped">Надето</option>
                    </>
                  ) : (
                    <>
                      <option value="stored">В инвентаре</option>
                      <option value="slotless">Без слота</option>
                    </>
                  )}
                </select>
              </label>
            )}
            {draft.type === 'weapon' && (
              <>
                <label>
                  Бронебойность
                  <NumericInput
                    type="number"
                    min="0"
                    value={draft.armorPenetration}
                    onChange={(e) => patchDraft({ armorPenetration: Number(e.target.value) })}
                  />
                </label>
                {draft.ammo && draft.ammo.max > 0 && (
                  <label>
                    Дистанции через дефис (например, 10-12-14 или 4-10)
                    <input
                      inputMode="numeric"
                      value={rangeText}
                      onChange={(e) => {
                        setRangeText(e.target.value);
                        setDraftError('');
                      }}
                    />
                  </label>
                )}
                {draft.ammo ? (
                  <>
                    <label>
                      Тип патронов
                      <input
                        value={draft.ammo.type ?? ''}
                        onChange={(e) => patchDraft({ ammo: { ...draft.ammo!, type: e.target.value } })}
                      />
                    </label>
                    {!newDraft && (
                      <label>
                        Боеприпасы сейчас
                        <NumericInput
                          type="number"
                          min="0"
                          step="1"
                          value={draft.ammo.current}
                          onChange={(e) =>
                            patchDraft({
                              ammo: {
                                ...draft.ammo!,
                                current: Math.max(
                                  0,
                                  Math.min(draft.ammo!.max, Math.trunc(Number(e.target.value) || 0)),
                                ),
                              },
                            })
                          }
                        />
                      </label>
                    )}
                    <label>
                      Максимум боеприпасов
                      <NumericInput
                        type="number"
                        min="0"
                        step="1"
                        value={draft.ammo.max}
                        onChange={(e) => {
                          const max = Math.max(0, Math.trunc(Number(e.target.value) || 0));
                          patchDraft({
                            ammo: { ...draft.ammo!, current: newDraft ? max : Math.min(draft.ammo!.current, max), max },
                          });
                        }}
                      />
                    </label>
                    <button type="button" className="text-action" onClick={() => patchDraft({ ammo: undefined })}>
                      Не учитывать боеприпасы
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => patchDraft({ ammo: { current: 0, max: 0, type: '' } })}
                  >
                    Добавить учёт боеприпасов
                  </button>
                )}
              </>
            )}
            {draft.type === 'armor' && (
              <>
                <label>
                  Уровень брони
                  <NumericInput
                    type="number"
                    min="0"
                    value={draft.armorLevel}
                    onChange={(e) => patchDraft({ armorLevel: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Максимальная прочность
                  <NumericInput
                    type="number"
                    min="0"
                    value={draft.maxDurability}
                    onChange={(e) => {
                      const maxDurability = Math.max(0, Number(e.target.value) || 0);
                      patchDraft({ maxDurability, durability: Math.min(draft.durability, maxDurability) });
                    }}
                  />
                </label>
              </>
            )}
            {draft.type === 'equipment' && (
              <SlotInputs value={draft.providedSlots} onChange={(providedSlots) => patchDraft({ providedSlots })} />
            )}
            {draft.type === 'consumable' && (
              <>
                <label>
                  Калории
                  <NumericInput
                    type="number"
                    step="any"
                    value={draft.resources.calories}
                    onChange={(e) =>
                      patchDraft({ resources: { ...draft.resources, calories: Number(e.target.value) } })
                    }
                  />
                </label>
                <label>
                  Элементы, г
                  <NumericInput
                    type="number"
                    step="any"
                    value={draft.resources.elementsG}
                    onChange={(e) =>
                      patchDraft({ resources: { ...draft.resources, elementsG: Number(e.target.value) } })
                    }
                  />
                </label>
                <label>
                  Стабилит, мг
                  <NumericInput
                    type="number"
                    step="any"
                    value={draft.resources.stabilitMg}
                    onChange={(e) =>
                      patchDraft({ resources: { ...draft.resources, stabilitMg: Number(e.target.value) } })
                    }
                  />
                </label>
              </>
            )}
            <fieldset className="item-traits">
              <legend>Трейты предмета (описательные)</legend>
              {(draft.traits ?? []).map((trait, index) => (
                <div className="item-trait-editor" key={trait.id}>
                  <label>
                    Название трейта
                    <input
                      value={trait.name}
                      onChange={(e) =>
                        patchDraft({
                          traits: (draft.traits ?? []).map((entry, i) =>
                            i === index ? { ...entry, name: e.target.value } : entry,
                          ),
                        })
                      }
                    />
                  </label>
                  <label>
                    Описание трейта
                    <textarea
                      rows={2}
                      value={trait.description}
                      onChange={(e) =>
                        patchDraft({
                          traits: (draft.traits ?? []).map((entry, i) =>
                            i === index ? { ...entry, description: e.target.value } : entry,
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="text-action danger"
                    onClick={() => patchDraft({ traits: (draft.traits ?? []).filter((_, i) => i !== index) })}
                  >
                    Удалить трейт
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="text-action"
                onClick={() => {
                  const trait: Trait = { id: crypto.randomUUID(), name: '', description: '', type: 'descriptive' };
                  patchDraft({ traits: [...(draft.traits ?? []), trait] });
                }}
              >
                Добавить трейт
              </button>
            </fieldset>
          </div>
          {draftError && (
            <p className="error-note" role="alert">
              {draftError}
            </p>
          )}
          <div className="dialog-actions">
            {newDraft && (
              <button
                className="text-action"
                onClick={() => {
                  setDraft(null);
                  setRangeText('');
                  setChoosingType(true);
                }}
              >
                Сменить тип
              </button>
            )}
            <button
              className="quiet-button"
              onClick={() => {
                setDraft(null);
                setNewDraft(false);
              }}
            >
              Отмена
            </button>
            <button className="primary-button" onClick={saveDraft}>
              Сохранить
            </button>
          </div>
        </section>
      )}
      {groups.map((group) => (
        <section className="panel" key={group.title}>
          <div className="eyebrow">ИНВЕНТАРЬ</div>
          <h2>{group.title}</h2>
          {character.items.filter(group.filter).length === 0 ? (
            <p className="muted">Пока нет предметов.</p>
          ) : (
            <div className="entity-list">
              {character.items.filter(group.filter).map((item) => (
                <article className="entity-row" key={item.id}>
                  <div>
                    <strong>{item.name}</strong>
                    <p>
                      {itemTypeLabel(item)}
                      {item.size ? ` · ${item.size}` : ' · без слота'}
                      {item.type === 'consumable' || item.type === 'misc' ? ` · количество: ${item.quantity ?? 1}` : ''}
                      {item.description ? ` · ${item.description}` : ''}
                    </p>
                    {itemStatSummary(item) && <p className="muted">{itemStatSummary(item)}</p>}
                    {item.traits?.map((trait) => (
                      <p className="muted" key={trait.id}>
                        <strong>{trait.name}</strong>
                        {trait.description ? ` · ${trait.description}` : ''}
                      </p>
                    ))}
                    {Object.values(deriveItemStats(character, item.id, [...statRegistry]))
                      .filter((result) => result.sources.length > 0)
                      .map((result) => (
                        <p className="muted" key={result.statId}>
                          {statRegistry.find((stat) => stat.id === result.statId)?.name}: {result.value} ·{' '}
                          {result.sources
                            .map((source) => `${source.label} (${source.operation} ${source.amount})`)
                            .join('; ')}
                        </p>
                      ))}
                    {item.type === 'consumable' && !item.ammunitionType && (
                      <p>
                        +{item.resources.calories} ккал · +{item.resources.elementsG} г · +{item.resources.stabilitMg}{' '}
                        мг
                      </p>
                    )}
                  </div>
                  <div className="inventory-item-controls">
                    <div className="item-actions">
                      {item.type === 'consumable' && !item.ammunitionType && (
                        <button
                          className="text-action"
                          disabled={(item.quantity ?? 1) === 0}
                          onClick={() => consume(item)}
                        >
                          Использовать
                        </button>
                      )}
                      {item.type === 'weapon' && item.ammo && item.ammo.max > 0 && (
                        <>
                          <button
                            className="text-action"
                            disabled={item.ammo.current === 0}
                            onClick={() => updateCharacter((current) => fireWeapon(current, item.id))}
                          >
                            Выстрелить
                          </button>
                          <button className="text-action" disabled={item.ammo.current > 0} onClick={() => reload(item)}>
                            Перезарядить
                          </button>
                        </>
                      )}
                      <button
                        className="text-action"
                        onClick={() => {
                          setDraft(item);
                          setNewDraft(false);
                          setRangeText(item.type === 'weapon' ? (item.ranges?.join('-') ?? '') : '');
                        }}
                      >
                        Изменить
                      </button>
                      {(item.type === 'armor' || item.type === 'equipment') && item.location === 'equipped' ? (
                        <button
                          className="text-action"
                          onClick={() => updateCharacter((current) => setItemEquipped(current, item.id, false))}
                        >
                          Снять
                        </button>
                      ) : (
                        (item.type === 'armor' || item.type === 'equipment') &&
                        item.location !== 'equipped' && (
                          <button
                            className="text-action"
                            onClick={() => updateCharacter((current) => setItemEquipped(current, item.id, true))}
                          >
                            Надеть
                          </button>
                        )
                      )}
                      <button className="text-action danger" onClick={() => deleteItem(item)}>
                        Удалить
                      </button>
                    </div>
                    {(item.type === 'consumable' || item.type === 'misc') && (
                      <div className="consumable-quantity" aria-label={`Количество: ${item.quantity ?? 1}`}>
                        <button
                          className="text-action"
                          aria-label={`Уменьшить количество ${item.name}`}
                          disabled={(item.quantity ?? 1) <= 0}
                          onClick={() => updateCharacter((current) => adjustStackQuantity(current, item.id, -1))}
                        >
                          −
                        </button>
                        <span>{item.quantity ?? 1}</span>
                        <button
                          className="text-action"
                          aria-label={`Увеличить количество ${item.name}`}
                          onClick={() => updateCharacter((current) => adjustStackQuantity(current, item.id, 1))}
                        >
                          ＋
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

function SlotInputs({
  value,
  onChange,
}: {
  value: { S: number; M: number; L: number };
  onChange: (next: { S: number; M: number; L: number }) => void;
}) {
  return (
    <div className="slot-inputs">
      {(['S', 'M', 'L'] as const).map((size) => (
        <label key={size}>
          Слоты {size}
          <NumericInput
            type="number"
            min="0"
            step="1"
            value={value[size]}
            onChange={(e) => onChange({ ...value, [size]: Math.max(0, Number(e.target.value)) })}
          />
        </label>
      ))}
    </div>
  );
}
