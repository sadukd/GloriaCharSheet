import type { Effect, Operation, StatDefinition } from '../domain/types';
import { SearchableSelect } from './SearchableSelect';
import { Button } from './ui/Button';

function makeId() { return globalThis.crypto?.randomUUID?.() ?? `effect-${Date.now()}-${Math.random().toString(36).slice(2)}`; }

export function EffectEditor({ effects, onChange, registry, target, itemId, items = [] }: {
  effects: Effect[];
  onChange: (effects: Effect[]) => void;
  registry: StatDefinition[];
  target: 'character' | 'item' | 'any';
  itemId?: string;
  items?: { id: string; name: string }[];
}) {
  const itemOptions = items;
  const available = registry.filter((stat) => (target === 'any' || stat.target === target) && !(target === 'any' && stat.target === 'item' && !itemId && itemOptions.length === 0));
  const add = () => {
    const stat = available[0];
    if (!stat) return;
    onChange([...effects, { id: makeId(), statId: stat.id, operation: stat.allowedOperations[0] ?? 'add', value: 0, ...(stat.target === 'item' && itemId ? { itemId } : {}) }]);
  };
  const patch = (id: string, update: Partial<Effect>) => onChange(effects.map((effect) => effect.id === id ? { ...effect, ...update } : effect));
  return <div className="effect-editor">
    {effects.map((effect) => {
      const stat = available.find((entry) => entry.id === effect.statId) ?? available[0];
      const operations = stat?.allowedOperations ?? ['add', 'multiply', 'override'] as Operation[];
      return <div className="effect-edit-row" key={effect.id}>
        <div><span className="field-caption">Характеристика</span><SearchableSelect label="Характеристика эффекта" value={effect.statId} onChange={(statId) => {
          const next = available.find((entry) => entry.id === statId);
          if (!next) return;
          patch(effect.id, { statId, operation: next.allowedOperations.includes(effect.operation) ? effect.operation : next.allowedOperations[0] ?? 'add', ...(next.target === 'item' ? { itemId: itemId ?? (itemOptions.some((item) => item.id === effect.itemId) ? effect.itemId : itemOptions[0]?.id) } : { itemId: undefined }) });
        }} items={available.map((entry) => ({ id: entry.id, label: entry.name, category: `${entry.category} · ${entry.unit || 'без единицы'}`, keywords: entry.keywords }))} /></div>
        {stat?.target === 'item' && !itemId && <label>Предмет-цель<select aria-label="Предмет-цель эффекта" value={effect.itemId ?? ''} onChange={(event) => patch(effect.id, { itemId: event.target.value || undefined })}><option value="">Выберите предмет</option>{itemOptions.map((item) => <option key={item.id} value={item.id}>{item.name || 'Без названия'}</option>)}</select></label>}
        <label>Операция<select value={effect.operation} onChange={(event) => patch(effect.id, { operation: event.target.value as Operation })}>{operations.map((operation) => <option key={operation} value={operation}>{operation === 'add' ? 'Добавить' : operation === 'multiply' ? 'Умножить' : 'Задать значение'}</option>)}</select></label>
        <label>Значение<input type="number" step="any" value={effect.value} onChange={(event) => patch(effect.id, { value: Number(event.target.value) })} /></label>
        <label>Условие<select value={effect.condition ?? ''} onChange={(event) => patch(effect.id, { condition: (event.target.value || undefined) as Effect['condition'] })}><option value="">Всегда</option><option value="fullSun">8 часов под прямым солнцем</option><option value="hibernation">Гибернация</option><option value="notHibernation">Бодрствование</option></select></label>
        <button type="button" className="text-action danger" aria-label="Удалить эффект" disabled={effects.length <= 1} onClick={() => onChange(effects.filter((entry) => entry.id !== effect.id))}>Удалить</button>
      </div>;
    })}
    <Button variant="secondary" className="gap-2 effect-add-button" onClick={add}>Добавить эффект</Button>
  </div>;
}
