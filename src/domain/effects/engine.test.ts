import { describe, expect, it } from 'vitest';
import { deriveItemStats, resolveEffects } from './engine';
import { statRegistry } from '../../catalogs/stats';
import { createSiphon } from '../../application/commands';

describe('effect resolution', () => {
  it('applies add, multiply, and override in that order and reports override conflicts', () => {
    const result = resolveEffects({ dailyCalories: 100 }, [
      { id: 'a', label: 'Сложение', effect: { id: 'a', statId: 'dailyCalories', operation: 'add', value: 10 } },
      { id: 'b', label: 'Умножение', effect: { id: 'b', statId: 'dailyCalories', operation: 'multiply', value: 2 } },
      { id: 'c', label: 'Первое значение', effect: { id: 'c', statId: 'dailyCalories', operation: 'override', value: 300 } },
      { id: 'd', label: 'Последнее значение', effect: { id: 'd', statId: 'dailyCalories', operation: 'override', value: 250 } },
    ], [...statRegistry], { fullSun: false, hibernation: false });
    expect(result.dailyCalories.value).toBe(250);
    expect(result.dailyCalories.warnings.join(' ')).toContain('Несколько эффектов');
  });

  it('skips duplicate source IDs and inactive conditions', () => {
    const effect = { id: 'same', statId: 'dailyCalories', operation: 'add' as const, value: 20, condition: 'fullSun' as const };
    const result = resolveEffects({ dailyCalories: 100 }, [
      { id: 'same', label: 'Ген', effect },
      { id: 'same', label: 'Дубликат', effect },
    ], [...statRegistry], { fullSun: false, hibernation: false });
    expect(result.dailyCalories.value).toBe(100);
    const active = resolveEffects({ dailyCalories: 100 }, [{ id: 'same', label: 'Ген', effect }], [...statRegistry], { fullSun: true, hibernation: false });
    expect(active.dailyCalories.value).toBe(120);
  });

  it('uses the inverse hibernation condition and rejects unsupported operations', () => {
    const result = resolveEffects({ dailyElements: 125 }, [
      { id: 'awake', label: 'Гибернационный метаболизм', effect: { id: 'awake', statId: 'dailyElements', operation: 'add', value: 50, condition: 'notHibernation' } },
    ], [...statRegistry], { fullSun: false, hibernation: false });
    expect(result.dailyElements.value).toBe(175);
    const invalid = resolveEffects({ armorLevel: 1 }, [
      { id: 'multiply', label: 'Недопустимый источник', effect: { id: 'multiply', statId: 'armorLevel', operation: 'multiply', value: 2 } },
    ], [...statRegistry], { fullSun: false, hibernation: false });
    expect(invalid.armorLevel.value).toBe(1);
    expect(invalid.armorLevel.warnings).toHaveLength(1);
  });

  it('maps exactly two weapon distances and leaves three-distance source formats uninterpreted', () => {
    const base = createSiphon({ name: 'Дистанции', age: null, personality: ['точный', 'терпеливый'], extraGene: null, geneticCompensation: true, selectedImplant: null, implantCompensation: true, neurocomputer: false });
    const two = { ...base, items: [{ id: 'two', name: 'Пистолет', description: '', type: 'weapon' as const, armorPenetration: 1, ranges: [4, 10], size: 'M' as const, location: 'equipped' as const }] };
    const stats = deriveItemStats(two, 'two', [...statRegistry]);
    expect(stats.optimalRange.value).toBe(4);
    expect(stats.maxRange.value).toBe(10);
    const three = { ...base, items: [{ ...two.items[0], id: 'three', ranges: [4, 10, 18] }] };
    const threeStats = deriveItemStats(three, 'three', [...statRegistry]);
    expect(threeStats.optimalRange.value).toBe(0);
    expect(threeStats.maxRange.value).toBe(0);
  });

  it('keeps aspects narrative and out of numerical calculations', () => {
    const base = createSiphon({ name: 'Цель', age: null, personality: ['точный', 'терпеливый'], extraGene: null, geneticCompensation: true, selectedImplant: null, implantCompensation: true, neurocomputer: false });
    const character = { ...base, items: [{ id: 'armor-one', name: 'Броня', description: '', type: 'armor' as const, armorLevel: 1, durability: 3, maxDurability: 3, size: null, location: 'equipped' as const }], aspects: [{ id: 'aspect', name: 'Защита', description: 'Только текст.' }] };
    expect(deriveItemStats(character, 'armor-one', [...statRegistry]).armorLevel.value).toBe(1);
  });
});
