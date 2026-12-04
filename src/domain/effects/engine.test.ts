import { describe, expect, it } from 'vitest';
import { dailyNeeds, deriveItemStats, resolveEffects, resolveImplantActivity } from './engine';
import { catalogSet, statRegistry } from '../../infrastructure/catalogs';
import { createCommands } from '../../application/commands';
const { createSiphon } = createCommands(catalogSet);

describe('effect resolution', () => {
  it('mathematically rounds fractional results at the end of resolution', () => {
    const result = resolveEffects({ dailyCalories: 10.5, movementSpeed: -1.5 }, [], [...statRegistry], {
      fullSun: false,
      hibernation: false,
    });
    expect(result.dailyCalories.value).toBe(11);
    expect(result.movementSpeed.value).toBe(-2);
  });

  it('applies a single override after add and multiply, while leaving conflicting overrides unresolved', () => {
    const result = resolveEffects(
      { dailyCalories: 100 },
      [
        { id: 'a', label: 'Сложение', effect: { id: 'a', statId: 'dailyCalories', operation: 'add', value: 10 } },
        { id: 'b', label: 'Умножение', effect: { id: 'b', statId: 'dailyCalories', operation: 'multiply', value: 2 } },
        {
          id: 'c',
          label: 'Первое значение',
          effect: { id: 'c', statId: 'dailyCalories', operation: 'override', value: 300 },
        },
        {
          id: 'd',
          label: 'Конфликтующее значение',
          effect: { id: 'd', statId: 'dailyCalories', operation: 'override', value: 250 },
        },
      ],
      [...statRegistry],
      { fullSun: false, hibernation: false },
    );
    expect(result.dailyCalories.value).toBe(220);
    expect(result.dailyCalories.warnings.join(' ')).toContain('не применены');
  });

  it('blocks daily consumption when daily need overrides conflict', () => {
    const character = {
      ...createSiphon({
        name: 'Проверка',
        age: null,
        personality: ['спокойный', 'наблюдательный'],
        extraGene: null,
        geneticCompensation: true,
        selectedImplant: null,
        implantCompensation: true,
        neurocomputer: false,
      }),
      geneIds: ['first-override', 'second-override'],
    };
    const report = dailyNeeds({
      base: { calories: 2000, elementsG: 125, stabilitMg: 0 },
      character,
      genes: [
        {
          id: 'first-override',
          name: 'Первый',
          effects: [{ id: 'one', statId: 'dailyCalories', operation: 'override', value: 100 }],
        },
        {
          id: 'second-override',
          name: 'Второй',
          effects: [{ id: 'two', statId: 'dailyCalories', operation: 'override', value: 50 }],
        },
      ],
      combinations: [],
      implants: [],
      registry: [...statRegistry],
    });
    expect(report.breakdown.dailyCalories.warnings).toHaveLength(1);
    expect(report.unresolvedRules).toContain('conflicting-overrides');
  });

  it('marks negative or non-finite daily needs unresolved', () => {
    const character = createSiphon({
      name: 'Недопустимая норма',
      age: null,
      personality: ['спокойный', 'наблюдательный'],
      extraGene: null,
      geneticCompensation: true,
      selectedImplant: null,
      implantCompensation: true,
      neurocomputer: false,
    });
    const genes = [
      {
        id: 'negative-need',
        name: 'Отрицательная норма',
        effects: [{ id: 'negative', statId: 'dailyCalories', operation: 'override' as const, value: -1 }],
      },
    ];
    const negative = dailyNeeds({
      base: { calories: 2000, elementsG: 125, stabilitMg: 0 },
      character: { ...character, geneIds: ['negative-need'] },
      genes,
      combinations: [],
      implants: [],
      registry: [...statRegistry],
    });
    expect(negative.unresolvedRules).toContain('invalid-daily-needs');

    const nonFinite = dailyNeeds({
      base: { calories: Number.MAX_VALUE, elementsG: 125, stabilitMg: 0 },
      character: {
        ...character,
        geneIds: ['overflow-need'],
      },
      genes: [
        {
          id: 'overflow-need',
          name: 'Переполнение нормы',
          effects: [{ id: 'overflow', statId: 'dailyCalories', operation: 'multiply' as const, value: 2 }],
        },
      ],
      combinations: [],
      implants: [],
      registry: [...statRegistry],
    });
    expect(nonFinite.unresolvedRules).toContain('invalid-daily-needs');
  });

  it('does not block a day for conflicting overrides unrelated to daily needs', () => {
    const character = {
      ...createSiphon({
        name: 'Проверка',
        age: null,
        personality: ['спокойный', 'наблюдательный'],
        extraGene: null,
        geneticCompensation: true,
        selectedImplant: null,
        implantCompensation: true,
        neurocomputer: false,
      }),
      geneIds: ['first-override', 'second-override'],
    };
    const report = dailyNeeds({
      base: { calories: 2000, elementsG: 125, stabilitMg: 0 },
      character,
      genes: [
        {
          id: 'first-override',
          name: 'Первый',
          effects: [{ id: 'one', statId: 'movementSpeed', operation: 'override', value: 7 }],
        },
        {
          id: 'second-override',
          name: 'Второй',
          effects: [{ id: 'two', statId: 'movementSpeed', operation: 'override', value: 8 }],
        },
      ],
      combinations: [],
      implants: [],
      registry: [...statRegistry],
    });
    expect(report.breakdown.movementSpeed.warnings.join(' ').toLocaleLowerCase('ru')).toContain('не применены');
    expect(report.unresolvedRules).not.toContain('conflicting-overrides');
  });

  it('skips duplicate source IDs and inactive conditions', () => {
    const effect = {
      id: 'same',
      statId: 'dailyCalories',
      operation: 'add' as const,
      value: 20,
      conditions: ['fullSun'] as const,
    };
    const result = resolveEffects(
      { dailyCalories: 100 },
      [
        { id: 'same', label: 'Ген', effect },
        { id: 'same', label: 'Дубликат', effect },
      ],
      [...statRegistry],
      { fullSun: false, hibernation: false },
    );
    expect(result.dailyCalories.value).toBe(100);
    const active = resolveEffects({ dailyCalories: 100 }, [{ id: 'same', label: 'Ген', effect }], [...statRegistry], {
      fullSun: true,
      hibernation: false,
    });
    expect(active.dailyCalories.value).toBe(120);
  });

  it('uses the inverse hibernation condition and rejects unsupported operations', () => {
    const result = resolveEffects(
      { dailyElements: 125 },
      [
        {
          id: 'awake',
          label: 'Гибернационный метаболизм',
          effect: { id: 'awake', statId: 'dailyElements', operation: 'add', value: 50, conditions: ['notHibernation'] },
        },
      ],
      [...statRegistry],
      { fullSun: false, hibernation: false },
    );
    expect(result.dailyElements.value).toBe(175);
    const invalid = resolveEffects(
      { armorLevel: 1 },
      [
        {
          id: 'multiply',
          label: 'Недопустимый источник',
          effect: { id: 'multiply', statId: 'armorLevel', operation: 'multiply', value: 2 },
        },
      ],
      [...statRegistry],
      { fullSun: false, hibernation: false },
    );
    expect(invalid.armorLevel.value).toBe(1);
    expect(invalid.armorLevel.warnings).toHaveLength(1);
  });

  it('requires every declared condition to be true', () => {
    const sources = [
      {
        id: 'sun-awake',
        label: 'Условный эффект',
        effect: {
          id: 'sun-awake',
          statId: 'dailyCalories',
          operation: 'add' as const,
          value: -200,
          conditions: ['fullSun', 'notHibernation'] as const,
        },
      },
    ];
    const registry = [...statRegistry];

    expect(
      resolveEffects({ dailyCalories: 2000 }, sources, registry, { fullSun: true, hibernation: false }).dailyCalories
        .value,
    ).toBe(1800);
    expect(
      resolveEffects({ dailyCalories: 2000 }, sources, registry, { fullSun: false, hibernation: false }).dailyCalories
        .value,
    ).toBe(2000);
    expect(
      resolveEffects({ dailyCalories: 2000 }, sources, registry, { fullSun: true, hibernation: true }).dailyCalories
        .value,
    ).toBe(2000);
  });

  it('maps exactly two weapon distances and leaves three-distance source formats uninterpreted', () => {
    const base = createSiphon({
      name: 'Дистанции',
      age: null,
      personality: ['точный', 'терпеливый'],
      extraGene: null,
      geneticCompensation: true,
      selectedImplant: null,
      implantCompensation: true,
      neurocomputer: false,
    });
    const two = {
      ...base,
      items: [
        {
          id: 'two',
          name: 'Пистолет',
          description: '',
          type: 'weapon' as const,
          armorPenetration: 1,
          ammo: { current: 4, max: 6, type: '9 мм' },
          ranges: [4, 10],
          size: 'M' as const,
          location: 'equipped' as const,
        },
      ],
    };
    const stats = deriveItemStats(two, 'two', [...statRegistry]);
    expect(stats.optimalRange.value).toBe(4);
    expect(stats.maxRange.value).toBe(10);
    const three = { ...base, items: [{ ...two.items[0], id: 'three', ranges: [4, 10, 18] }] };
    const threeStats = deriveItemStats(three, 'three', [...statRegistry]);
    expect(threeStats.optimalRange.value).toBe(0);
    expect(threeStats.maxRange.value).toBe(0);
    const melee = { ...base, items: [{ ...two.items[0], id: 'melee', ammo: undefined, ranges: undefined }] };
    const meleeStats = deriveItemStats(melee, 'melee', [...statRegistry]);
    expect(meleeStats.optimalRange.value).toBe(1);
    expect(meleeStats.maxRange.value).toBe(1);
  });

  it('propagates a disabled dependency through an implant dependency chain', () => {
    const definitions = [
      {
        id: 'atp-converter',
        name: 'АТФ',
        description: '',
        category: 'power',
        dailyStabilitMg: 1,
        dependencies: [],
        effects: [],
      },
      {
        id: 'chain-one',
        name: 'Первый',
        description: '',
        category: 'test',
        dailyStabilitMg: 1,
        dependencies: ['atp-converter'],
        effects: [],
      },
      {
        id: 'chain-two',
        name: 'Второй',
        description: '',
        category: 'test',
        dailyStabilitMg: 1,
        dependencies: ['chain-one'],
        effects: [],
      },
    ];
    const character = createSiphon({
      name: 'Цепочка',
      age: null,
      personality: ['спокойный', 'наблюдательный'],
      extraGene: null,
      geneticCompensation: true,
      selectedImplant: null,
      implantCompensation: true,
      neurocomputer: false,
    });
    const chain = {
      ...character,
      implants: [
        { id: 'atp', definitionId: 'atp-converter', disabled: true },
        { id: 'one', definitionId: 'chain-one', disabled: false },
        { id: 'two', definitionId: 'chain-two', disabled: false },
      ],
    };

    expect(resolveImplantActivity(chain, definitions)).toMatchObject([
      { instanceId: 'atp', active: false, missingDependencies: [] },
      { instanceId: 'one', active: false, missingDependencies: ['atp-converter'] },
      { instanceId: 'two', active: false, missingDependencies: ['chain-one'] },
    ]);
  });

  it('keeps aspects narrative and out of numerical calculations', () => {
    const base = createSiphon({
      name: 'Цель',
      age: null,
      personality: ['точный', 'терпеливый'],
      extraGene: null,
      geneticCompensation: true,
      selectedImplant: null,
      implantCompensation: true,
      neurocomputer: false,
    });
    const character = {
      ...base,
      items: [
        {
          id: 'armor-one',
          name: 'Броня',
          description: '',
          type: 'armor' as const,
          armorLevel: 1,
          durability: 3,
          maxDurability: 3,
          size: null,
          location: 'equipped' as const,
        },
      ],
      aspects: [{ id: 'aspect', name: 'Защита', description: 'Только текст.' }],
    };
    expect(deriveItemStats(character, 'armor-one', [...statRegistry]).armorLevel.value).toBe(1);
  });
});
