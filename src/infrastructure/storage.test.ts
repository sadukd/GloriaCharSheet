import { describe, expect, it } from 'vitest';
import { createSiphon } from '../application/commands';
import { exportCharacter, validateImportedCharacter } from './storage';

const character = () => createSiphon({ name: 'Сохранение', age: 44, personality: ['спокойный', 'внимательный'], extraGene: null, geneticCompensation: true, selectedImplant: null, implantCompensation: true, neurocomputer: false });

describe('character JSON', () => {
  it('round-trips the current schema and retains editable state', () => {
    const saved = character();
    saved.resources.calories = -12.5;
    saved.items = [{ id: 'ration', name: 'Паёк', description: 'Герметичный. Описание.', size: 'S', location: 'stored', quantity: 5, type: 'consumable', resources: { calories: 500, elementsG: 50, stabilitMg: 0 } }];
    saved.aspects = [{ id: 'aspect', name: 'Опыт', description: 'Нарративный аспект.' }];
    saved.skills = [{ id: 'skill', name: 'Метка', description: 'Два раза за бой', maxUses: 2, remainingUses: 1, resetTrigger: 'combat' }];
    const parsed = validateImportedCharacter(JSON.parse(exportCharacter(saved)) as unknown);
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data).toEqual(saved);
  });

  it('rejects unsupported versions and unknown catalog references before replacement', () => {
    const saved = character();
    expect(validateImportedCharacter({ ...saved, schemaVersion: 99 }).success).toBe(false);
    expect(validateImportedCharacter({ ...saved, geneIds: [...saved.geneIds, 'missing-gene'] }).success).toBe(false);
    expect(validateImportedCharacter({ ...saved, profile: { ...saved.profile, speciesId: 'missing-species' } }).success).toBe(false);
  });

  it('rejects v1 saves without changing the expected current schema', () => {
    expect(validateImportedCharacter({ ...character(), schemaVersion: 1 }).success).toBe(false);
  });

  it('rejects duplicate IDs and computational effects that target missing items', () => {
    const saved = character();
    expect(validateImportedCharacter({ ...saved, geneIds: [...saved.geneIds, saved.geneIds[0]] }).success).toBe(false);
    const withSkill = { ...saved, skills: [{ id: 'skill', name: 'Эффект', description: '', maxUses: 1, remainingUses: 1, resetTrigger: 'combat' as const, type: 'computational' as const, effects: [{ id: 'e1', statId: 'armorLevel', operation: 'add' as const, value: 1, itemId: 'missing-item' }] }] };
    expect(validateImportedCharacter(withSkill).success).toBe(false);
  });
});
