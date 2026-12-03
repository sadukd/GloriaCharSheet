import { describe, expect, it } from 'vitest';
import { createCommands } from '../application/commands';
import { catalogSet } from './catalogs';
const { createSiphon } = createCommands(catalogSet);
import { exportCharacter, validateImportedCharacter } from './storage';

const character = () =>
  createSiphon({
    name: 'Сохранение',
    age: 44,
    personality: ['спокойный', 'внимательный'],
    extraGene: null,
    geneticCompensation: true,
    selectedImplant: null,
    implantCompensation: true,
    neurocomputer: false,
  });

describe('character JSON', () => {
  it('round-trips the current schema and retains editable state', () => {
    const saved = character();
    saved.resources.calories = -12.5;
    saved.items = [
      {
        id: 'ration',
        name: 'Паёк',
        description: 'Герметичный. Описание.',
        size: 'S',
        location: 'stored',
        quantity: 5,
        type: 'consumable',
        resources: { calories: 500, elementsG: 50, stabilitMg: 0 },
      },
    ];
    saved.aspects = [{ id: 'aspect', name: 'Опыт', description: 'Нарративный аспект.' }];
    saved.skills = [
      {
        id: 'skill',
        type: 'descriptive',
        name: 'Метка',
        description: 'Два раза за бой',
        maxUses: 2,
        remainingUses: 1,
        resetTrigger: 'combat',
      },
    ];
    const parsed = validateImportedCharacter(JSON.parse(exportCharacter(saved)) as unknown);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toEqual(saved);
  });

  it('rejects unsupported versions and unknown catalog references before replacement', () => {
    const saved = character();
    expect(validateImportedCharacter({ ...saved, schemaVersion: 99 }).success).toBe(false);
    expect(validateImportedCharacter({ ...saved, geneIds: [...saved.geneIds, 'missing-gene'] }).success).toBe(false);
    expect(
      validateImportedCharacter({ ...saved, profile: { ...saved.profile, speciesId: 'missing-species' } }).success,
    ).toBe(false);
  });

  it('rejects imported health state when critical status disagrees with current HP', () => {
    const saved = character();
    expect(validateImportedCharacter({ ...saved, health: { ...saved.health, currentHp: 0 } }).success).toBe(false);
    expect(validateImportedCharacter({ ...saved, health: { ...saved.health, critical: true } }).success).toBe(false);
  });

  it('rejects v1 saves without changing the expected current schema', () => {
    expect(validateImportedCharacter({ ...character(), schemaVersion: 1 }).success).toBe(false);
  });

  it('migrates legacy v2 descriptive skills without discarding the character', () => {
    const saved = character();
    const legacy = {
      ...saved,
      skills: [
        {
          id: 'legacy-skill',
          name: 'Старый навык',
          description: '',
          maxUses: 1,
          remainingUses: 1,
          resetTrigger: 'day',
        },
      ],
    };
    const parsed = validateImportedCharacter(legacy);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.skills[0]).toMatchObject({ id: 'legacy-skill', type: 'descriptive' });
  });

  it('preserves old computational skill effects as inert description text', () => {
    const saved = character();
    const imported = {
      ...saved,
      skills: [
        {
          id: 'legacy-computed',
          name: 'Старый рывок',
          description: 'Старое описание',
          maxUses: 1,
          remainingUses: 1,
          resetTrigger: 'combat',
          type: 'computational',
          effects: [{ id: 'legacy-effect', statId: 'movementSpeed', operation: 'add', value: 2 }],
        },
      ],
    };
    const parsed = validateImportedCharacter(imported);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.skills[0].type).toBe('descriptive');
      expect(parsed.data.skills[0].description).toContain('legacy-effect');
    }
  });

  it('rejects duplicate modification definitions', () => {
    const saved = character();
    expect(
      validateImportedCharacter({
        ...saved,
        implants: [...saved.implants, { ...saved.implants[0] }],
      }).success,
    ).toBe(false);
    const duplicateGeneIds = [...saved.geneIds, saved.geneIds[0]];
    expect(validateImportedCharacter({ ...saved, geneIds: duplicateGeneIds }).success).toBe(false);
    expect(
      validateImportedCharacter({
        ...saved,
        implants: [...saved.implants, { ...saved.implants[0], id: 'duplicate-instance' }],
      }).success,
    ).toBe(false);
  });

  it('rejects unknown data and item placement or durability violations instead of dropping fields', () => {
    const saved = character();
    expect(validateImportedCharacter({ ...saved, unexpected: { executable: 'data' } }).success).toBe(false);
    expect(
      validateImportedCharacter({
        ...saved,
        items: [
          {
            id: 'armor',
            name: 'Панцирь',
            description: '',
            type: 'armor',
            size: 'M',
            location: 'equipped',
            armorLevel: 1,
            durability: 4,
            maxDurability: 3,
          },
        ],
      }).success,
    ).toBe(false);
  });
});
