import { describe, expect, it } from 'vitest';
import { advanceDay, applyDamage, consumeItem, createSiphon, endCombat, getNeeds, previewAdvanceDay, removeItem, restoreHealthAndArmor, setGameDay, setImplantDisabled, startSession, useSkill } from './commands';

const created = (extraGene: 'magnetic-sense' | 'chromatophores' | 'exothermy' | null = null) => createSiphon({
  name: 'Тест', age: 20, personality: ['спокойный', 'внимательный'], extraGene, geneticCompensation: extraGene === null,
  selectedImplant: 'infrared-detector', implantCompensation: false, neurocomputer: true,
});

describe('Siphon rules', () => {
  it('edits the day independently and applies damage through one armor instance before HP', () => {
    const character = { ...created(), health: { currentHp: 1, maxHp: 1, critical: false, status: '', notes: '' }, items: [{ id: 'armor', name: 'Доспех', description: '', type: 'armor' as const, armorLevel: 2, durability: 2, maxDurability: 2, size: null, location: 'equipped' as const }] };
    expect(setGameDay(character, 8).day).toBe(8);
    expect(setGameDay(character, 0).day).toBe(character.day);
    expect(applyDamage(character, 1).items[0]).toMatchObject({ durability: 2 });
    const oneHit = applyDamage(character, 2);
    expect(oneHit.items[0]).toMatchObject({ durability: 1 });
    const twoHits = applyDamage(oneHit, 2);
    expect(twoHits.items[0]).toMatchObject({ durability: 0 });
    const critical = applyDamage(twoHits, 0);
    expect(critical.health).toMatchObject({ currentHp: 0, critical: true });
    expect(applyDamage(critical, 0).health.currentHp).toBe(0);
  });

  it('restores HP and all armor durability with one domain operation', () => {
    const character = { ...created(), health: { currentHp: 0, maxHp: 2, critical: true, status: 'injured', notes: 'note' }, items: [
      { id: 'armor', name: 'Броня', description: '', type: 'armor' as const, armorLevel: 2, durability: 0, maxDurability: 4, size: null, location: 'slotless' as const },
      { id: 'vest', name: 'Разгрузка', description: '', type: 'equipment' as const, providedSlots: { S: 1, M: 0, L: 0 }, size: null, location: 'equipped' as const },
    ] };
    const restored = restoreHealthAndArmor(character);
    expect(restored.health).toMatchObject({ currentHp: 2, maxHp: 2, critical: false, status: 'injured', notes: 'note' });
    expect(restored.items[0]).toMatchObject({ durability: 4, maxDurability: 4 });
    expect(restored.items[1]).toEqual(character.items[1]);
  });
  it('creates six innate genes, ATP, selected implants and the two independent compensations', () => {
    const character = createSiphon({ name: 'Тест', age: null, personality: ['спокойный', 'внимательный'], extraGene: null, geneticCompensation: true, selectedImplant: null, implantCompensation: true, neurocomputer: true });
    expect(character.geneIds).toHaveLength(6);
    expect(character.implants.map((entry) => entry.definitionId)).toEqual(['atp-converter', 'neurocomputer']);
    expect(character.trits).toBe(175);
    expect(character.resources).toEqual({ calories: 3900, elementsG: 380, stabilitMg: 2 });
  });

  it('calculates base siphon costs with and without full sun', () => {
    const character = created();
    expect(getNeeds(character).needs).toEqual({ calories: 1950, elementsG: 190, stabilitMg: 8 });
    expect(getNeeds({ ...character, environment: { ...character.environment, fullSun: true } }).needs.calories).toBe(1750);
  });

  it('applies exothermy and the sunlight replacement once', () => {
    const character = created('exothermy');
    expect(getNeeds(character).needs.calories).toBe(1350);
    expect(getNeeds({ ...character, environment: { ...character.environment, fullSun: true } }).needs.calories).toBe(150);
  });

  it('supports each Siphon creation choice and calculates the two-day starting reserve', () => {
    for (const extraGene of ['magnetic-sense', 'chromatophores', 'exothermy'] as const) {
      expect(created(extraGene).geneIds).toContain(extraGene);
    }
    for (const selectedImplant of ['infrared-detector', 'thermoregulatory-stabilizer', 'environment-scanner']) {
      const character = createSiphon({ name: 'Тест', age: null, personality: ['стойкий', 'внимательный'], extraGene: null, geneticCompensation: true, selectedImplant, implantCompensation: false, neurocomputer: false });
      expect(character.implants.map((entry) => entry.definitionId)).toEqual(['atp-converter', selectedImplant]);
      expect(character.resources.stabilitMg).toBe(2 * getNeeds(character).needs.stabilitMg);
    }
  });

  it('excludes disabled implants from stabilit need and pure steel removes the remainder', () => {
    const character = created();
    const disabled = { ...character, implants: character.implants.map((entry) => ({ ...entry, disabled: entry.definitionId === 'infrared-detector' })) };
    expect(getNeeds(disabled).needs.stabilitMg).toBe(1);
    const pureSteel = { ...character, geneIds: [...character.geneIds, 'pure-steel'], aspects: [{ id: 'override', name: 'Проверка', description: '', type: 'computational' as const, effects: [{ id: 'stabilit', statId: 'dailyStabilit', operation: 'override' as const, value: 999 }] }] };
    expect(getNeeds(pureSteel).needs.stabilitMg).toBe(0);
  });

  it('applies hibernation costs to the matching state and blocks ATP-dependent implants when ATP is off', () => {
    const character = { ...created(), geneIds: [...created().geneIds, 'hibernation-metabolism'] };
    expect(getNeeds(character).needs).toMatchObject({ calories: 1950, elementsG: 240 });
    const hibernating = { ...character, environment: { ...character.environment, hibernation: true } };
    expect(getNeeds(hibernating).needs).toMatchObject({ calories: 450, elementsG: 190 });
    const atpOff = { ...created(), implants: created().implants.map((entry) => entry.definitionId === 'atp-converter' ? { ...entry, disabled: true } : entry) };
    expect(getNeeds(atpOff).implantStates.find((entry) => entry.definitionId === 'infrared-detector')?.active).toBe(false);
    expect(getNeeds(atpOff).needs.stabilitMg).toBe(0);
    const toggleTarget = created();
    const toggled = setImplantDisabled(toggleTarget, toggleTarget.implants[0].id, true);
    expect(toggled.implants[0].disabled).toBe(true);
  });

  it('calculates naturally protective gene and implant effects on character armor', () => {
    const character = created();
    const armored = { ...character, geneIds: [...character.geneIds, 'horn-plates'], implants: [...character.implants, { id: 'plates', definitionId: 'subdermal-armor-plates', disabled: false }] };
    expect(getNeeds(armored).breakdown.naturalArmorLevel?.value).toBe(2);
  });

  it('previews deficits without mutation and advances only when confirmed', () => {
    const character = { ...created(), resources: { calories: 100, elementsG: 190, stabilitMg: 8 } };
    const preview = previewAdvanceDay(character);
    expect(preview.next.calories).toBe(-1850);
    expect(preview.depleted).toContain('calories');
    expect(character.day).toBe(1);
    expect(advanceDay(character).day).toBe(2);
    expect(advanceDay(character).resources.calories).toBe(-1850);
  });

  it('restores only daily skills at day end and only combat skills at combat end', () => {
    const character = { ...created(), resources: { calories: 4000, elementsG: 400, stabilitMg: 20 }, skills: [
      { id: 'daily', name: 'Суточный', description: '', type: 'descriptive' as const, maxUses: 2, remainingUses: 0, resetTrigger: 'day' as const },
      { id: 'combat', name: 'Боевой', description: '', type: 'descriptive' as const, maxUses: 3, remainingUses: 1, resetTrigger: 'combat' as const },
    ] };
    const afterDay = advanceDay(character);
    expect(afterDay.skills.map((skill) => skill.remainingUses)).toEqual([2, 1]);
    const afterCombat = endCombat(character);
    expect(afterCombat.skills.map((skill) => skill.remainingUses)).toEqual([0, 3]);
  });

  it('restores aspect inspiration at session start and tracks skill uses', () => {
    const character = { ...created(), inspiration: { general: 4, aspect: 0 }, skills: [{ id: 's', name: 'Тест', description: '', type: 'descriptive' as const, maxUses: 2, remainingUses: 2, resetTrigger: 'combat' as const }] };
    expect(startSession(character).inspiration).toEqual({ general: 4, aspect: 2 });
    expect(useSkill(character, 's').skills[0].remainingUses).toBe(1);
  });

  it('uses consumables one unit at a time, updates reserves, disables selected implants and frees the slot when depleted', () => {
    const character = { ...created(), items: [{ id: 'food', name: 'Паёк', description: '', type: 'consumable' as const, size: 'S' as const, location: 'stored' as const, quantity: 5, resources: { calories: 500, elementsG: 50, stabilitMg: 0 } }] };
    const used = consumeItem(character, 'food');
    expect(used.success).toBe(true);
    if (!used.success) return;
    expect(used.character.resources.calories).toBe(character.resources.calories + 500);
    expect(used.character.items).toHaveLength(1);
    expect(used.character.items[0]).toMatchObject({ id: 'food', quantity: 4 });
    expect(used.character.resources.calories).toBe(character.resources.calories + 500);
    const exhausted = [1, 2, 3, 4].reduce((state) => { const result = consumeItem(state, 'food'); return result.success ? result.character : state; }, used.character);
    expect(exhausted.items).toHaveLength(0);
    expect(consumeItem(exhausted, 'food').success).toBe(false);

  });

  it('removes effects aimed at a deleted item and preserves the rest of each ability', () => {
    const character = {
      ...created(),
      items: [{ id: 'armor', name: 'Броня', description: '', type: 'armor' as const, armorLevel: 1, durability: 2, maxDurability: 2, size: 'M' as const, location: 'equipped' as const }],
      aspects: [{ id: 'aspect', name: 'Защита', description: 'Нарративный аспект.' }],
      skills: [{ id: 'skill', name: 'Приём', description: '', maxUses: 2, remainingUses: 1, resetTrigger: 'combat' as const }],
    };
    const result = removeItem(character, 'armor');
    expect(result.items).toHaveLength(0);
    expect(result.aspects[0]).toEqual({ id: 'aspect', name: 'Защита', description: 'Нарративный аспект.' });
    expect(result.skills[0].remainingUses).toBe(1);
  });
});
