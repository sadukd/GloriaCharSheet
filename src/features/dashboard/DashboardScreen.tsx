import { useState } from 'react';
import type { Character, Resources, SpeciesDefinition } from '../../domain/types';
import { armorDurabilityMaximum, armorLevelTotal } from '../../domain/combat/armor';
import { NumericInput } from '../../shared/ui/NumericInput';
import {
  adjustInspiration,
  adjustTritBalance,
  fullyHeal,
  repairArmor,
  setArmorPool,
  setEnvironment,
  type NeedsReport,
} from '../../application/commands';

const amount = (value: number, unit: string) => `${value} ${unit}`;
function ResourceCard({
  label,
  value,
  need,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  need: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <article className="resource-card">
      <div className="resource-label">{label}</div>
      <strong>{amount(value, unit)}</strong>
      <label className="resource-edit">
        Изменить запас
        <NumericInput
          aria-label={`${label}: текущий запас`}
          type="number"
          step="any"
          value={value}
          onChange={(event) =>
            onChange(
              event.currentTarget.value === '' || event.currentTarget.value === '-'
                ? 0
                : Number(event.currentTarget.value),
            )
          }
        />
      </label>
      <div className="resource-foot">
        <span>
          Расход: {amount(need, unit)}/сут · прогноз:{' '}
          <b className={value - need <= 0 && need > 0 ? 'forecast-low' : ''}>{amount(value - need, unit)}</b>
        </span>
        <span className="adjust">
          <button aria-label={`Уменьшить ${label}`} onClick={() => onChange(value - 1)}>
            −
          </button>
          <button aria-label={`Увеличить ${label}`} onClick={() => onChange(value + 1)}>
            +
          </button>
        </span>
      </div>
    </article>
  );
}

export function DashboardScreen({
  character,
  onChange,
  onEndDay,
  updateCharacter,
  getNeeds,
  previewAdvanceDay,
  species,
  sections,
  applyDamage,
  setGameDay,
  startSession,
  endCombat,
}: {
  character: Character;
  onChange: (key: keyof Resources, value: number) => void;
  onEndDay: () => void;
  updateCharacter: (fn: (current: Character) => Character) => void;
  getNeeds: (character: Character) => NeedsReport;
  previewAdvanceDay: (character: Character) => { depleted: (keyof Resources)[]; next: Resources; canAdvance: boolean };
  species: readonly SpeciesDefinition[];
  sections: readonly { id: string; label: string; icon: string }[];
  applyDamage: (character: Character, armorPenetration: number) => Character;
  setGameDay: (character: Character, day: number) => Character;
  startSession: (character: Character) => Character;
  endCombat: (character: Character) => Character;
}) {
  const [damageOpen, setDamageOpen] = useState(false);
  const [damageBb, setDamageBb] = useState('');
  const [damageError, setDamageError] = useState('');
  const [tritEditorOpen, setTritEditorOpen] = useState(false);
  const [tritDelta, setTritDelta] = useState('');
  const needs = getNeeds(character);
  const dayPreview = previewAdvanceDay(character);
  return (
    <>
      <div className="stats-strip">
        <div>
          <span>ДЕНЬ</span>
          <b>{character.day}</b>
          <label>
            Изменить день{' '}
            <NumericInput
              aria-label="Игровой день"
              type="number"
              min="1"
              step="1"
              value={character.day}
              onChange={(event) => updateCharacter((current) => setGameDay(current, Number(event.target.value)))}
            />
          </label>
        </div>
        <div>
          <span>ТРИТЫ</span>
          <b>
            {character.trits} <small>TR</small>
          </b>
          <button className="quiet-button trit-adjust-trigger" onClick={() => setTritEditorOpen((open) => !open)}>
            Пополнить/Снять
          </button>
          {tritEditorOpen && (
            <form
              className="trit-adjust-form"
              onSubmit={(event) => {
                event.preventDefault();
                const amount = Number(tritDelta);
                if (tritDelta.trim() && Number.isFinite(amount)) {
                  updateCharacter((current) => adjustTritBalance(current, amount));
                  setTritDelta('');
                  setTritEditorOpen(false);
                }
              }}
            >
              <label>
                Сумма TR
                <NumericInput
                  aria-label="Сумма изменения тритов"
                  type="number"
                  step="any"
                  value={tritDelta}
                  onChange={(event) => setTritDelta(event.target.value)}
                />
              </label>
              <button
                className="text-action"
                type="submit"
                disabled={!tritDelta.trim() || !Number.isFinite(Number(tritDelta))}
              >
                Применить
              </button>
            </form>
          )}
        </div>
        <div>
          <span>ВИД</span>
          <b>
            {species.find((entry) => entry.id === character.profile.speciesId)?.name ?? character.profile.speciesId}
          </b>
        </div>
        <div>
          <span>СКОРОСТЬ</span>
          <b>
            {needs.breakdown.movementSpeed?.value ?? 6} <small>клеток/действие</small>
          </b>
        </div>
      </div>
      <div className="home-status-grid">
        <section className="panel compact-panel">
          <div className="eyebrow">СОСТОЯНИЕ ПЕРСОНАЖА</div>
          <div className="home-status-line status-group-title">
            <span>Здоровье</span>
          </div>
          <div className="home-status-line">
            <strong>
              {character.health.currentHp}/{character.health.maxHp} HP ·{' '}
              {character.health.critical ? 'Критическое состояние' : character.health.status || 'стабильно'}
            </strong>
          </div>
          <div className="home-status-line">
            <button
              className="text-action"
              disabled={character.health.currentHp === character.health.maxHp && !character.health.status}
              onClick={() => updateCharacter((current) => fullyHeal(current))}
            >
              Полностью вылечить
            </button>
          </div>
          <div className="home-status-line status-group-title">
            <span>Броня</span>
          </div>
          <div className="home-status-line">
            <button
              className="text-action"
              onClick={() => {
                setDamageError('');
                setDamageOpen((open) => !open);
              }}
            >
              Нанести урон
            </button>
            {damageOpen && (
              <form
                className="damage-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  const penetration = Number(damageBb);
                  if (damageBb.trim() && Number.isFinite(penetration) && penetration >= 0) {
                    updateCharacter((current) => applyDamage(current, penetration));
                    setDamageOpen(false);
                    setDamageBb('');
                    setDamageError('');
                  }
                }}
              >
                <label>
                  Бронебойность успешной атаки (ББ)
                  <NumericInput
                    autoFocus
                    type="number"
                    min="0"
                    step="any"
                    value={damageBb}
                    onChange={(event) => setDamageBb(event.target.value)}
                  />
                </label>
                <button className="quiet-button" type="submit" disabled={!damageBb.trim()}>
                  Применить
                </button>
                <button className="text-action" type="button" onClick={() => setDamageOpen(false)}>
                  Отмена
                </button>
              </form>
            )}
            {damageError && (
              <p className="warning-note" role="alert">
                {damageError}
              </p>
            )}
          </div>
          <div className="home-status-line">
            <span>Уровень брони</span>
            <strong>
              {armorLevelTotal(character, needs.breakdown.naturalArmorLevel?.value ?? character.armorLevel)}
            </strong>
          </div>
          <label className="resource-edit">
            Естественная броня · максимум
            <NumericInput
              aria-label="Естественная броня: максимум"
              type="number"
              min="0"
              step="any"
              value={character.naturalArmorMaxDurability}
              onChange={(event) =>
                updateCharacter((current) => setArmorPool(current, { naturalMaximum: Number(event.target.value) || 0 }))
              }
            />
          </label>
          <div className="home-status-line">
            <span>Прочность</span>
            <strong>
              {character.armorPoolCurrent} / {armorDurabilityMaximum(character)}
            </strong>
          </div>
          <div className="home-status-line">
            <button
              className="text-action"
              disabled={character.armorPoolCurrent >= armorDurabilityMaximum(character)}
              onClick={() => updateCharacter((current) => repairArmor(current))}
            >
              Починить броню полностью
            </button>
          </div>
        </section>
        <section className="panel compact-panel">
          <div className="eyebrow">ВДОХНОВЕНИЕ</div>
          {(
            [
              ['Общее', 'general', 20],
              ['Аспектное', 'aspect', 2],
            ] as const
          ).map(([label, key, max]) => (
            <div className="inspiration-inline" key={key}>
              <span>{label}</span>
              <b>
                {character.inspiration[key]} / {max}
              </b>
              <button
                aria-label={`Уменьшить ${label}`}
                onClick={() => updateCharacter((current) => adjustInspiration(current, key, -1))}
              >
                −
              </button>
              <button
                aria-label={`Увеличить ${label}`}
                onClick={() => updateCharacter((current) => adjustInspiration(current, key, 1))}
              >
                ＋
              </button>
            </div>
          ))}
        </section>
      </div>
      <div className="section-title">
        <div>
          <h3>Внутренние ресурсы</h3>
          <p>Суточная потребность рассчитана по текущему листу</p>
        </div>
        <span className="line" />
      </div>
      <div className="resource-grid">
        <ResourceCard
          label="Калории"
          value={character.resources.calories}
          need={needs.needs.calories}
          unit="ккал"
          onChange={(v) => onChange('calories', v)}
        />
        <ResourceCard
          label="Элементы"
          value={character.resources.elementsG}
          need={needs.needs.elementsG}
          unit="г"
          onChange={(v) => onChange('elementsG', v)}
        />
        <ResourceCard
          label="Стабилит"
          value={character.resources.stabilitMg}
          need={needs.needs.stabilitMg}
          unit="мг"
          onChange={(v) => onChange('stabilitMg', v)}
        />
      </div>
      <div className="command-row">
        <div className="environment-checks">
          <button
            type="button"
            className="environment-toggle"
            aria-pressed={character.environment.fullSun}
            onClick={() =>
              updateCharacter((current) => setEnvironment(current, { fullSun: !current.environment.fullSun }))
            }
          >
            8 часов под прямым солнцем
          </button>
          <button
            type="button"
            className="environment-toggle"
            aria-pressed={character.environment.hibernation}
            onClick={() =>
              updateCharacter((current) => setEnvironment(current, { hibernation: !current.environment.hibernation }))
            }
          >
            Состояние гибернации
          </button>
        </div>
        {needs.unresolvedRules.length > 0 && (
          <div className="warning-note" role="alert">
            {needs.warnings.join(' ')}
          </div>
        )}
        <div className="home-actions">
          <button className="quiet-button" onClick={() => updateCharacter(startSession)}>
            Начало партии
          </button>
          <button className="quiet-button" onClick={() => updateCharacter(endCombat)}>
            Бой завершён
          </button>
          <button className="primary-button" disabled={!dayPreview.canAdvance} onClick={onEndDay}>
            Завершить день <span>→</span>
          </button>
        </div>
      </div>
      <div className="section-title">
        <div>
          <h3>Быстрый доступ</h3>
          <p>Основные разделы листа</p>
        </div>
        <span className="line" />
      </div>
      <div className="quick-grid">
        {sections.slice(1).map((item, index) => (
          <a className="quick-card" href={`#/character/${character.id}/${item.id}`} key={item.id}>
            <div className="quick-top">
              <span className="quick-icon">{item.icon}</span>
              <span className="arrow">↗</span>
            </div>
            <div className="quick-index">РАЗДЕЛ 0{index + 2}</div>
            <strong>{item.label}</strong>
            <span className="quick-desc">
              Открыть раздел <span>→</span>
            </span>
          </a>
        ))}
      </div>
    </>
  );
}
