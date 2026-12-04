import { describe, expect, it } from 'vitest';
import { createCommands } from './commands';
import { catalogSet } from '../infrastructure/catalogs';
import { DomainError } from '../domain/errors';

const {
  advanceDay,
  addGene,
  addImplant,
  addSymbiote,
  updateSymbiote,
  removeSymbiote,
  adjustStackQuantity,
  adjustTritBalance,
  addAspect,
  addSkill,
  adjustInspiration,
  adjustSpeciesResource,
  applyDamage,
  consumeItem,
  createSiphon,
  endCombat,
  fireWeapon,
  getNeeds,
  previewAdvanceDay,
  removeAspect,
  removeGeneAt,
  removeImplant,
  replaceImportedCharacter,
  setTritBalance,
  setEnvironment,
  setMaximumHp,
  fullyHeal,
  setArmorPool,
  repairArmor,
  setItemEquipped,
  setImplantDisabled,
  setResource,
  saveItem,
  removeSkill,
  reloadWeapon,
  setGameDay,
  startSession,
  useSkill,
  updateAspect,
  updateSkill,
  updateHealth,
  updateProfile,
  validateCharacterState,
} = createCommands(catalogSet);

const created = (extraGene: 'magnetic-sense' | 'chromatophores' | 'exothermy' | null = null) =>
  createSiphon({
    name: 'Тест',
    age: 20,
    personality: ['спокойный', 'внимательный'],
    extraGene,
    geneticCompensation: extraGene === null,
    selectedImplant: 'infrared-detector',
    implantCompensation: false,
    neurocomputer: true,
  });

describe('Siphon rules', () => {
  it('creates, edits, and removes abilities through validated application operations', () => {
    const character = created();
    const withAspect = addAspect(character, '  Защитник  ', 'Описание');
    expect(withAspect.aspects[0]).toMatchObject({ name: 'Защитник', description: 'Описание' });
    const aspectId = withAspect.aspects[0].id;
    expect(updateAspect(withAspect, aspectId, { name: 'Опора', description: 'Новое' }).aspects[0].name).toBe('Опора');
    expect(removeAspect(withAspect, aspectId).aspects).toHaveLength(0);

    const withSkill = addSkill(character, {
      name: '  Манёвр  ',
      description: 'Описание',
      maxUses: 2,
      resetTrigger: 'combat',
    });
    expect(withSkill.skills[0]).toMatchObject({ name: 'Манёвр', maxUses: 2, remainingUses: 2 });
    const skillId = withSkill.skills[0].id;
    expect(
      updateSkill(withSkill, skillId, {
        name: 'Новый манёвр',
        description: 'Изменено',
        maxUses: 1,
        resetTrigger: 'day',
      }).skills[0],
    ).toMatchObject({ maxUses: 1, remainingUses: 1, resetTrigger: 'day' });
    expect(removeSkill(withSkill, skillId).skills).toHaveLength(0);
    expect(() => addSkill(character, { name: 'Навык', description: '', maxUses: -1, resetTrigger: 'day' })).toThrow(
      DomainError,
    );
    expect(() => useSkill(character, 'missing-skill')).toThrow(DomainError);
    expect(() =>
      updateSkill(character, 'missing-skill', {
        name: 'Навык',
        description: '',
        maxUses: 1,
        resetTrigger: 'day',
      }),
    ).toThrow(DomainError);
    expect(() => updateAspect(character, 'missing-aspect', { name: 'Аспект', description: '' })).toThrow(DomainError);
  });

  it('clamps manual counters to their defined lower and upper bounds', () => {
    const character = created();
    expect(adjustInspiration(character, 'general', -1).inspiration.general).toBe(0);
    expect(
      adjustInspiration({ ...character, inspiration: { general: 20, aspect: 2 } }, 'general', 1).inspiration.general,
    ).toBe(20);
    expect(adjustInspiration(character, 'aspect', 3).inspiration.aspect).toBe(2);
    expect(adjustSpeciesResource(character, 'contacts', -1).speciesState.contacts).toBe(0);
    expect(() => adjustInspiration(character, 'general', 0.5)).toThrow(DomainError);
    expect(() => adjustSpeciesResource(character, 'contacts', Number.NaN)).toThrow(DomainError);
  });

  it('installs and removes organism entries through commands and rejects unavailable definitions', () => {
    const character = created();
    const gene = catalogSet.genes[0];
    const withGene = addGene(character, gene.id, catalogSet.genes);
    expect(withGene.geneIds.at(-1)).toBe(gene.id);
    expect(() => addGene(withGene, gene.id, catalogSet.genes)).toThrow(
      expect.objectContaining({ code: 'DUPLICATE_GENE' }),
    );
    expect(removeGeneAt(withGene, withGene.geneIds.length - 1).geneIds).toEqual(character.geneIds);
    expect(() => removeGeneAt(character, -1)).toThrow(DomainError);
    expect(() => addGene(character, 'unknown', catalogSet.genes)).toThrow(DomainError);

    const implant = catalogSet.implants[0];
    const withImplant = addImplant(character, implant.id, catalogSet.implants);
    const added = withImplant.implants.at(-1)!;
    expect(added).toMatchObject({ definitionId: implant.id, disabled: false });
    expect(() => addImplant(withImplant, implant.id, catalogSet.implants)).toThrow(
      expect.objectContaining({ code: 'DUPLICATE_IMPLANT' }),
    );
    expect(setImplantDisabled(withImplant, added.id, true).implants.at(-1)).toMatchObject({ disabled: true });
    expect(
      setImplantDisabled(setImplantDisabled(withImplant, added.id, true), added.id, false).implants.at(-1),
    ).toMatchObject({ disabled: false });
    expect(removeImplant(withImplant, added.id).implants).toEqual(character.implants);
    expect(() => addImplant(character, 'unknown', catalogSet.implants)).toThrow(DomainError);
  });

  it('edits character symbiotes and adds their costs to daily calories and elements only', () => {
    const character = created();
    const baseline = getNeeds(character).needs;
    const installed = addSymbiote(character, {
      name: 'Культура',
      description: 'Описательная способность',
      dailyCalories: 250,
      dailyElementsG: 12,
    });
    const symbiote = installed.symbiotes[0];
    expect(getNeeds(installed).needs).toEqual({
      calories: baseline.calories + 250,
      elementsG: baseline.elementsG + 12,
      stabilitMg: baseline.stabilitMg,
    });
    expect(getNeeds(installed).breakdown.dailyCalories?.sources).toContainEqual(
      expect.objectContaining({ label: 'Симбиот: Культура', amount: 250 }),
    );
    expect(updateSymbiote(installed, symbiote.id, { ...symbiote, name: 'Новая культура' }).symbiotes[0].name).toBe(
      'Новая культура',
    );
    expect(removeSymbiote(installed, symbiote.id).symbiotes).toEqual([]);
    expect(() => addSymbiote(character, { name: ' ', description: '', dailyCalories: 0, dailyElementsG: 0 })).toThrow(
      DomainError,
    );
    expect(() =>
      addSymbiote(character, { name: 'Ошибка', description: '', dailyCalories: -1, dailyElementsG: 0 }),
    ).toThrow(DomainError);
  });

  it('updates profile and health with explicit HP invariants', () => {
    const character = { ...created(), speciesState: { contacts: 2 } };
    const changedSpecies = updateProfile(character, { speciesId: 'ignis' });
    expect(changedSpecies.profile.speciesId).toBe('ignis');
    expect(changedSpecies.speciesState).toEqual({});
    expect(updateProfile(character, { role: 'Разведчик' }).speciesState).toEqual({ contacts: 2 });
    expect(setTritBalance(character, 12.5).trits).toBe(12.5);
    expect(() => setTritBalance(character, Number.NaN)).toThrow(DomainError);
    expect(updateHealth(character, { maxHp: 4, currentHp: 3 }).health).toMatchObject({
      currentHp: 3,
      maxHp: 4,
      critical: false,
    });
    expect(updateHealth(character, { currentHp: 0 }).health.critical).toBe(true);
    expect(setMaximumHp(character, 0).health).toMatchObject({ currentHp: 0, maxHp: 0, critical: true });
    expect(() => updateHealth(character, { currentHp: 2 })).toThrow(DomainError);
    expect(() => updateHealth(character, { maxHp: -1 })).toThrow(DomainError);
    expect(() => setMaximumHp(character, Number.POSITIVE_INFINITY)).toThrow(DomainError);
    const imported = { ...character, id: 'foreign-id' };
    expect(replaceImportedCharacter(character, imported).id).toBe(character.id);
  });

  it('fully heals health and repairs the shared armor pool without changing notes', () => {
    const character = {
      ...created(),
      health: { currentHp: 1, maxHp: 5, critical: false, status: 'Ранен', notes: 'Старый шрам' },
      naturalArmorMaxDurability: 2,
      armorPoolCurrent: 0,
      items: [
        {
          id: 'armor',
          name: 'Панцирь',
          description: '',
          type: 'armor' as const,
          size: null,
          location: 'equipped' as const,
          armorLevel: 1,
          durability: 1,
          maxDurability: 3,
        },
      ],
    };
    expect(fullyHeal(character).health).toEqual({
      currentHp: 5,
      maxHp: 5,
      critical: false,
      status: '',
      notes: 'Старый шрам',
    });
    expect(repairArmor(character).armorPoolCurrent).toBe(5);
  });

  it('validates application state before persistence with a stable domain error', () => {
    const character = created();
    expect(validateCharacterState(character)).toEqual(character);
    expect(() => validateCharacterState({ ...character, inspiration: { general: 21, aspect: 0 } })).toThrow(
      DomainError,
    );
    try {
      validateCharacterState({ ...character, inspiration: { general: 21, aspect: 0 } });
    } catch (error) {
      expect(error).toMatchObject({ code: 'INVALID_CHARACTER_STATE' });
    }
  });

  it('updates environment, internal resources, and currency through commands', () => {
    const character = created();
    expect(setResource(character, 'calories', -5).resources.calories).toBe(-5);
    expect(() => setResource(character, 'elementsG', Number.NaN)).toThrow(DomainError);
    expect(setEnvironment(character, { fullSun: true }).environment.fullSun).toBe(true);
    expect(adjustTritBalance(character, 2.5).trits).toBe(character.trits + 2.5);
    expect(() => adjustTritBalance(character, Number.POSITIVE_INFINITY)).toThrow(DomainError);
  });

  it('saves inventory entries and adjusts consumable quantities through commands', () => {
    const character = created();
    const food = {
      id: 'food',
      name: 'Пайок',
      description: '',
      type: 'consumable' as const,
      size: 'S' as const,
      location: 'stored' as const,
      resources: { calories: 500, elementsG: 50, stabilitMg: 0 },
      quantity: 2,
    };
    const withFood = saveItem(character, food);
    expect(withFood.items).toEqual([food]);
    expect(adjustStackQuantity(withFood, 'food', -1).items[0]).toMatchObject({ quantity: 1 });
    expect(adjustStackQuantity(withFood, 'food', -9).items[0]).toMatchObject({ quantity: 0 });
    expect(() => adjustStackQuantity(withFood, 'food', 0.5)).toThrow(DomainError);
    expect(() => adjustStackQuantity(withFood, 'missing-item', 1)).toThrow(DomainError);
    expect(() => setItemEquipped(withFood, 'food', true)).toThrow(DomainError);
    expect(() => setItemEquipped(withFood, 'missing-item', true)).toThrow(DomainError);
    expect(saveItem(withFood, { ...food, name: 'Изменённый паёк' }).items[0]).toMatchObject({
      name: 'Изменённый паёк',
    });
  });

  it('uses stable domain error codes for invalid creation input', () => {
    expect(() => createSiphon({ name: '', age: null, personality: ['спокойный', 'внимательный'] })).toThrow(
      DomainError,
    );
    try {
      createSiphon({ name: '', age: null, personality: ['спокойный', 'внимательный'] });
    } catch (error) {
      expect(error).toMatchObject({ code: 'INVALID_NAME' });
    }
  });

  it('edits the day independently and applies damage through one armor instance before HP', () => {
    const character = {
      ...created(),
      armorPoolCurrent: 2,
      health: { currentHp: 1, maxHp: 1, critical: false, status: '', notes: '' },
      items: [
        {
          id: 'armor',
          name: 'Доспех',
          description: '',
          type: 'armor' as const,
          armorLevel: 2,
          durability: 2,
          maxDurability: 2,
          size: null,
          location: 'equipped' as const,
        },
      ],
    };
    expect(setGameDay(character, 8).day).toBe(8);
    expect(() => setGameDay(character, 0)).toThrow(DomainError);
    expect(() => applyDamage(character, -1)).toThrow(DomainError);
    expect(applyDamage(character, 1).armorPoolCurrent).toBe(2);
    const oneHit = applyDamage(character, 2);
    expect(oneHit.armorPoolCurrent).toBe(1);
    const twoHits = applyDamage(oneHit, 2);
    expect(twoHits.armorPoolCurrent).toBe(0);
    const critical = applyDamage(twoHits, 0);
    expect(critical.health).toMatchObject({ currentHp: 0, critical: true });
    expect(applyDamage(critical, 0).health.currentHp).toBe(0);
  });

  it('applies damage to the shared pool with multiple armor pieces', () => {
    const character = {
      ...created(),
      armorPoolCurrent: 5,
      items: [
        {
          id: 'armor-a',
          name: 'A',
          description: '',
          type: 'armor' as const,
          armorLevel: 1,
          durability: 2,
          maxDurability: 2,
          size: null,
          location: 'equipped' as const,
        },
        {
          id: 'armor-b',
          name: 'B',
          description: '',
          type: 'armor' as const,
          armorLevel: 3,
          durability: 4,
          maxDurability: 4,
          size: null,
          location: 'equipped' as const,
        },
      ],
    };
    expect(applyDamage(character, 4).armorPoolCurrent).toBe(4);
  });

  it('uses computed natural armor from installed genes for the damage threshold', () => {
    const base = created();
    const character = {
      ...base,
      geneIds: [...base.geneIds, 'horn-plates'],
      naturalArmorMaxDurability: 1,
      armorPoolCurrent: 1,
    };
    expect(getNeeds(character).breakdown.naturalArmorLevel?.value).toBe(1);
    expect(applyDamage(character, 0).armorPoolCurrent).toBe(1);
    expect(applyDamage(character, 1).armorPoolCurrent).toBe(0);
  });

  it('clamps the shared armor pool when an equipped armor is removed', () => {
    const character = {
      ...created(),
      armorPoolCurrent: 7,
      naturalArmorMaxDurability: 2,
      items: [
        {
          id: 'armor',
          name: 'Панцирь',
          description: '',
          type: 'armor' as const,
          armorLevel: 1,
          durability: 4,
          maxDurability: 5,
          size: null,
          location: 'equipped' as const,
        },
      ],
    };
    expect(setItemEquipped(character, 'armor', false).armorPoolCurrent).toBe(2);
    expect(setArmorPool(character, { naturalMaximum: 1 }).armorPoolCurrent).toBe(6);
  });

  it('initializes natural armor durability with its maximum but does not restore an established pool', () => {
    const character = { ...created(), armorPoolCurrent: 0 };
    const initialized = setArmorPool(character, { naturalMaximum: 5 });
    expect(initialized).toMatchObject({ naturalArmorMaxDurability: 5, armorPoolCurrent: 5 });
    expect(setArmorPool({ ...initialized, armorPoolCurrent: 2 }, { naturalMaximum: 7 }).armorPoolCurrent).toBe(2);
  });

  it('creates a slotless ammunition consumable only with a newly created weapon', () => {
    const weapon = {
      id: 'test-weapon',
      name: 'Пистолет',
      description: '',
      size: 'S' as const,
      location: 'stored' as const,
      type: 'weapon' as const,
      armorPenetration: 2,
      ranges: [4, 10],
      ammo: { current: 10, max: 10, type: '9 мм' },
    };
    const withWeapon = saveItem(created(), weapon);
    const ammo = withWeapon.items.filter((item) => item.type === 'consumable');
    expect(ammo).toHaveLength(1);
    expect(ammo[0]).toMatchObject({
      name: 'Патроны',
      size: null,
      location: 'slotless',
      quantity: 10,
      description: 'Тип: 9 мм',
    });
    const edited = saveItem(withWeapon, { ...weapon, ammo: { ...weapon.ammo, current: 4 } });
    expect(edited.items.filter((item) => item.type === 'consumable')).toHaveLength(1);
  });

  it('creates six innate genes, ATP, selected implants and the two independent compensations', () => {
    const character = createSiphon({
      name: 'Тест',
      age: null,
      personality: ['спокойный', 'внимательный'],
      extraGene: null,
      geneticCompensation: true,
      selectedImplant: null,
      implantCompensation: true,
      neurocomputer: true,
    });
    expect(character.geneIds).toHaveLength(6);
    expect(character.implants.map((entry) => entry.definitionId)).toEqual(['atp-converter', 'neurocomputer']);
    expect(character.trits).toBe(175);
    expect(character.resources).toEqual({ calories: 3900, elementsG: 380, stabilitMg: 2 });
  });

  it('calculates base siphon costs with and without full sun', () => {
    const character = created();
    expect(getNeeds(character).needs).toEqual({ calories: 1950, elementsG: 190, stabilitMg: 8 });
    expect(getNeeds({ ...character, environment: { ...character.environment, fullSun: true } }).needs.calories).toBe(
      1750,
    );
  });

  it('applies exothermy and the sunlight replacement once', () => {
    const character = created('exothermy');
    expect(getNeeds(character).needs.calories).toBe(1350);
    expect(getNeeds({ ...character, environment: { ...character.environment, fullSun: true } }).needs.calories).toBe(
      150,
    );
  });

  it('supports each Siphon creation choice and calculates the two-day starting reserve', () => {
    for (const extraGene of ['magnetic-sense', 'chromatophores', 'exothermy'] as const) {
      expect(created(extraGene).geneIds).toContain(extraGene);
    }
    for (const selectedImplant of ['infrared-detector', 'thermoregulatory-stabilizer', 'environment-scanner']) {
      const character = createSiphon({
        name: 'Тест',
        age: null,
        personality: ['стойкий', 'внимательный'],
        extraGene: null,
        geneticCompensation: true,
        selectedImplant,
        implantCompensation: false,
        neurocomputer: false,
      });
      expect(character.implants.map((entry) => entry.definitionId)).toEqual(['atp-converter', selectedImplant]);
      expect(character.resources.stabilitMg).toBe(2 * getNeeds(character).needs.stabilitMg);
    }
  });

  it('does not charge disabled implants, allows day advance, and pure steel removes the remainder', () => {
    const character = created();
    const disabled = {
      ...character,
      implants: character.implants.map((entry) => ({ ...entry, disabled: entry.definitionId === 'infrared-detector' })),
    };
    expect(getNeeds(disabled).needs.stabilitMg).toBe(1);
    expect(getNeeds(disabled).unresolvedRules).not.toContain('inactive-implant-stabilit');
    expect(advanceDay(disabled).day).toBe(disabled.day + 1);
    const pureSteel = {
      ...character,
      geneIds: [...character.geneIds, 'pure-steel'],
    };
    expect(getNeeds(pureSteel).needs.stabilitMg).toBe(0);
    expect(getNeeds(pureSteel).unresolvedRules).toEqual([]);
  });

  it('applies the Guardian stabilit discount only with no genes and fewer than three installed implants', () => {
    const base = created();
    const guardian = {
      ...base,
      profile: { ...base.profile, speciesId: 'guardian' },
      geneIds: [],
      implants: base.implants.slice(0, 2),
    };
    expect(guardian.implants).toHaveLength(2);
    expect(getNeeds(guardian).needs.stabilitMg).toBe(6);
    expect(getNeeds(guardian).breakdown.dailyStabilit.sources).toContainEqual(
      expect.objectContaining({ label: 'Чистый генотип', operation: 'multiply', amount: 0.75 }),
    );

    const withGenes = { ...guardian, geneIds: ['toxin-resistance'] };
    expect(getNeeds(withGenes).needs.stabilitMg).toBe(8);

    const threeImplants = {
      ...guardian,
      implants: base.implants,
    };
    expect(getNeeds(threeImplants).needs.stabilitMg).toBe(8);
  });

  it('gives pure steel priority over conflicting stabilit overrides', () => {
    const catalogs = {
      ...catalogSet,
      genes: [
        ...catalogSet.genes,
        {
          id: 'test-stabilit-override-a',
          name: 'Переопределение Стабилита A',
          category: 'Тест',
          description: '',
          effects: [
            {
              id: 'test-stabilit-override-a-effect',
              statId: 'dailyStabilit',
              operation: 'override' as const,
              value: 20,
            },
          ],
        },
        {
          id: 'test-stabilit-override-b',
          name: 'Переопределение Стабилита B',
          category: 'Тест',
          description: '',
          effects: [
            {
              id: 'test-stabilit-override-b-effect',
              statId: 'dailyStabilit',
              operation: 'override' as const,
              value: 30,
            },
          ],
        },
      ],
    };
    const customCommands = createCommands(catalogs);
    const base = created();
    const character = {
      ...base,
      geneIds: [...base.geneIds, 'pure-steel', 'test-stabilit-override-a', 'test-stabilit-override-b'],
    };
    const report = customCommands.getNeeds(character);

    expect(report.needs.stabilitMg).toBe(0);
    expect(report.unresolvedRules).not.toContain('conflicting-overrides');
    expect(report.breakdown.dailyStabilit.sources).toEqual([
      { id: 'pure-steel:stabilit-immunity', label: 'Чистая сталь', operation: 'override', amount: 0 },
    ]);
  });

  it('marks duplicate modifications unresolved defensively in a malformed in-memory character', () => {
    const character = created();
    const duplicateGene = { ...character, geneIds: [...character.geneIds, 'toxin-resistance'] };
    expect(getNeeds(duplicateGene).unresolvedRules).toContain('duplicate-modification-effects');
    expect(previewAdvanceDay(duplicateGene).canAdvance).toBe(false);

    const detector = character.implants.find((implant) => implant.definitionId === 'infrared-detector')!;
    const duplicateImplant = {
      ...character,
      implants: [...character.implants, { ...detector, id: 'duplicate-detector' }],
    };
    expect(getNeeds(duplicateImplant).unresolvedRules).toContain('duplicate-modification-effects');
    expect(previewAdvanceDay(duplicateImplant).canAdvance).toBe(false);
  });

  it('blocks daily consumption while multiple overrides conflict under Q08', () => {
    const conflictingCatalogs = {
      ...catalogSet,
      genes: [
        ...catalogSet.genes,
        {
          id: 'test-override-a',
          name: 'Переопределение A',
          category: 'Тест',
          description: '',
          effects: [
            { id: 'test-override-a-effect', statId: 'dailyCalories', operation: 'override' as const, value: 100 },
          ],
        },
        {
          id: 'test-override-b',
          name: 'Переопределение B',
          category: 'Тест',
          description: '',
          effects: [
            { id: 'test-override-b-effect', statId: 'dailyCalories', operation: 'override' as const, value: 50 },
          ],
        },
      ],
    };
    const customCommands = createCommands(conflictingCatalogs);
    const baseCharacter = created();
    const character = {
      ...baseCharacter,
      geneIds: [...baseCharacter.geneIds, 'test-override-a', 'test-override-b'],
      resources: { calories: 10000, elementsG: 1000, stabilitMg: 1000 },
    };
    expect(customCommands.previewAdvanceDay(character).unresolvedRules).toContain('conflicting-overrides');
    expect(customCommands.previewAdvanceDay(character).canAdvance).toBe(false);
    expect(customCommands.advanceDay(character)).toBe(character);
  });

  it('blocks day advancement when a daily requirement is negative', () => {
    const invalidCatalogs = {
      ...catalogSet,
      genes: [
        ...catalogSet.genes,
        {
          id: 'test-negative-need',
          name: 'Недопустимая норма',
          category: 'Тест',
          description: '',
          effects: [
            { id: 'test-negative-need-effect', statId: 'dailyCalories', operation: 'override' as const, value: -1 },
          ],
        },
      ],
    };
    const customCommands = createCommands(invalidCatalogs);
    const character = {
      ...created(),
      geneIds: [...created().geneIds, 'test-negative-need'],
      resources: { calories: 10000, elementsG: 1000, stabilitMg: 1000 },
    };

    expect(customCommands.previewAdvanceDay(character).unresolvedRules).toContain('invalid-daily-needs');
    expect(customCommands.previewAdvanceDay(character).canAdvance).toBe(false);
    expect(customCommands.advanceDay(character)).toBe(character);
  });

  it('applies hibernation costs to the matching state and blocks ATP-dependent implants when ATP is off', () => {
    const character = { ...created(), geneIds: [...created().geneIds, 'hibernation-metabolism'] };
    expect(getNeeds(character).needs).toMatchObject({ calories: 1950, elementsG: 240 });
    const hibernating = { ...character, environment: { ...character.environment, hibernation: true } };
    expect(getNeeds(hibernating).needs).toMatchObject({ calories: 450, elementsG: 190 });
    const atpOff = {
      ...created(),
      implants: created().implants.map((entry) =>
        entry.definitionId === 'atp-converter' ? { ...entry, disabled: true } : entry,
      ),
    };
    expect(getNeeds(atpOff).implantStates.find((entry) => entry.definitionId === 'infrared-detector')?.active).toBe(
      false,
    );
    expect(getNeeds(atpOff).needs.stabilitMg).toBe(0);
  });

  it('calculates naturally protective gene and implant effects on character armor', () => {
    const character = created();
    const armored = {
      ...character,
      geneIds: [...character.geneIds, 'horn-plates'],
      implants: [...character.implants, { id: 'plates', definitionId: 'subdermal-armor-plates', disabled: false }],
    };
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
    const character = {
      ...created(),
      resources: { calories: 4000, elementsG: 400, stabilitMg: 20 },
      skills: [
        {
          id: 'daily',
          name: 'Суточный',
          description: '',
          type: 'descriptive' as const,
          maxUses: 2,
          remainingUses: 0,
          resetTrigger: 'day' as const,
        },
        {
          id: 'combat',
          name: 'Боевой',
          description: '',
          type: 'descriptive' as const,
          maxUses: 3,
          remainingUses: 1,
          resetTrigger: 'combat' as const,
        },
      ],
    };
    const afterDay = advanceDay(character);
    expect(afterDay.skills.map((skill) => skill.remainingUses)).toEqual([2, 3]);
    const afterCombat = endCombat(character);
    expect(afterCombat.skills.map((skill) => skill.remainingUses)).toEqual([0, 3]);
  });

  it('restores aspect inspiration at session start and tracks skill uses', () => {
    const character = {
      ...created(),
      inspiration: { general: 4, aspect: 0 },
      skills: [
        {
          id: 's',
          name: 'Тест',
          description: '',
          type: 'descriptive' as const,
          maxUses: 2,
          remainingUses: 2,
          resetTrigger: 'combat' as const,
        },
      ],
    };
    expect(startSession(character).inspiration).toEqual({ general: 4, aspect: 2 });
    expect(useSkill(character, 's').skills[0].remainingUses).toBe(1);
  });

  it('consumes one unit from a stacked consumable and applies resources once', () => {
    const character = {
      ...created(),
      items: [
        {
          id: 'food',
          name: 'Паёк',
          description: '',
          type: 'consumable' as const,
          size: 'S' as const,
          location: 'stored' as const,
          quantity: 5,
          resources: { calories: 500, elementsG: 50, stabilitMg: 0 },
        },
      ],
    };
    const result = consumeItem(character, 'food');
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.character.items[0]).toMatchObject({ quantity: 4 });
    expect(result.character.resources.calories).toBe(character.resources.calories + 500);
  });

  it('uses a single consumable and keeps the stack at zero', () => {
    const character = {
      ...created(),
      items: [
        {
          id: 'food',
          name: 'Паёк',
          description: '',
          type: 'consumable' as const,
          size: 'S' as const,
          location: 'stored' as const,
          resources: { calories: 500, elementsG: 50, stabilitMg: 0 },
        },
      ],
    };
    const used = consumeItem(character, 'food');
    expect(used.success).toBe(true);
    if (!used.success) return;
    expect(used.character.resources.calories).toBe(character.resources.calories + 500);
    expect(used.character.items).toHaveLength(1);
    expect(used.character.items[0]).toMatchObject({ quantity: 0 });
    expect(consumeItem(used.character, 'food').success).toBe(false);
  });

  it('fires one round and reloads a partial amount from the inventory stack', () => {
    const weapon = {
      id: 'weapon',
      name: 'Пистолет',
      description: '',
      type: 'weapon' as const,
      size: 'S' as const,
      location: 'stored' as const,
      armorPenetration: 0,
      ammo: { current: 2, max: 6, type: '9 мм' },
    };
    let character = saveItem(created(), weapon);
    character = fireWeapon(character, 'weapon');
    expect(character.items.find((item) => item.id === 'weapon')).toMatchObject({ ammo: { current: 1, max: 6 } });
    character = saveItem(character, { ...weapon, ammo: { ...weapon.ammo, current: 0 } });
    character = {
      ...character,
      items: character.items.map((item) => (item.type === 'consumable' ? { ...item, quantity: 3 } : item)),
    };
    const reloaded = reloadWeapon(character, 'weapon');
    expect(reloaded.success).toBe(true);
    if (!reloaded.success) return;
    expect(reloaded.character.items.find((item) => item.id === 'weapon')).toMatchObject({
      ammo: { current: 3, max: 6 },
    });
    expect(reloaded.character.items.find((item) => item.type === 'consumable')).toMatchObject({ quantity: 0 });
    expect(() => fireWeapon(reloaded.character, 'weapon')).not.toThrow();
  });
});

describe('data-driven species creation', () => {
  const createCharacter = createCommands(catalogSet).createCharacter;
  const selectionsFor = (speciesId: string, compensation: boolean) => {
    const definition = catalogSet.species.find((entry) => entry.id === speciesId)!;
    return Object.fromEntries(
      definition.creationRules.map((rule) => {
        const count = rule.minSelections ?? rule.count;
        if (count === 0) return [rule.id, []];
        if (compensation) {
          const compensationOption = rule.options.find(
            (option) => !option.deprecated && option.grants.some((grant) => grant.type === 'trits'),
          );
          if (compensationOption && rule.wholeSetCompensationOptionId === compensationOption.id)
            return [rule.id, [compensationOption.id]];
          return [
            rule.id,
            compensationOption
              ? Array.from({ length: count }, () => compensationOption.id)
              : rule.options.slice(0, count).map((option) => option.id),
          ];
        }
        const distinctOptions = [...new Map(rule.options.map((option) => [option.id, option])).values()];
        return [rule.id, distinctOptions.slice(0, count).map((option) => option.id)];
      }),
    );
  };

  it('creates every declared species from its innate definitions and selection rules', () => {
    for (const definition of catalogSet.species) {
      const character = createCharacter({
        speciesId: definition.id,
        name: `Тест ${definition.name}`,
        age: null,
        personality: ['спокойный', 'наблюдательный'],
        selections: selectionsFor(definition.id, false),
      });
      expect(character.profile.speciesId).toBe(definition.id);
      expect(character.geneIds).toEqual(expect.arrayContaining(definition.innateGeneIds));
      expect(character.implants.map((implant) => implant.definitionId)).toEqual(
        expect.arrayContaining(definition.innateImplantIds),
      );
      expect(character.items).toEqual([]);
      const needs = getNeeds(character).needs;
      const selectedGrants = definition.creationRules.flatMap((rule) =>
        (selectionsFor(definition.id, false)[rule.id] ?? []).flatMap(
          (optionId) => rule.options.find((option) => option.id === optionId)?.grants ?? [],
        ),
      );
      const selectedAnyImplant = selectedGrants.some((grant) => grant.type === 'implant');
      expect(character.implants.filter((implant) => implant.definitionId === 'atp-converter')).toHaveLength(
        definition.innateImplantIds.includes('atp-converter') || selectedAnyImplant ? 1 : 0,
      );
      const initialResources = { calories: 0, elementsG: 0, stabilitMg: 0 };
      for (const grant of selectedGrants)
        if (grant.type === 'resource')
          Object.assign(
            initialResources,
            Object.fromEntries(
              Object.entries(grant.values).map(([key, value]) => [
                key,
                initialResources[key as keyof typeof initialResources] + value,
              ]),
            ),
          );
      expect(character.resources).toEqual({
        calories: needs.calories * 2 + initialResources.calories,
        elementsG: needs.elementsG * 2 + initialResources.elementsG,
        stabilitMg: needs.stabilitMg * 2 + initialResources.stabilitMg,
      });
      expect(character.speciesState).toMatchObject(definition.initialSpeciesState);
    }
  });

  it('applies the Alchemist even gene exchange and rejects an odd removal count', () => {
    const alchemist = catalogSet.species.find((entry) => entry.id === 'alchemist')!;
    const selected = selectionsFor(alchemist.id, false);
    const removeGeneIds = alchemist.innateGeneIds.slice(0, 2);
    const exchanged = createCharacter({
      speciesId: alchemist.id,
      name: 'Алхимик',
      age: null,
      personality: ['спокойный', 'наблюдательный'],
      selections: selected,
      geneExchange: { removeGeneIds, addGeneIds: ['magnetic-sense'] },
    });
    expect(exchanged.geneIds).not.toEqual(expect.arrayContaining(removeGeneIds));
    expect(exchanged.geneIds).toContain('magnetic-sense');
    expect(() =>
      createCharacter({
        speciesId: alchemist.id,
        name: 'Ошибка',
        age: null,
        personality: ['а', 'б'],
        selections: selected,
        geneExchange: { removeGeneIds: [alchemist.innateGeneIds[0]], addGeneIds: [] },
      }),
    ).toThrow(expect.objectContaining({ code: 'INVALID_GENE_EXCHANGE' }));
  });

  it('applies each documented compensation once per declined selection', () => {
    for (const definition of catalogSet.species) {
      const selections = selectionsFor(definition.id, true);
      const character = createCharacter({
        speciesId: definition.id,
        name: `Компенсация ${definition.name}`,
        age: null,
        personality: ['спокойный', 'внимательный'],
        selections,
      });
      const expectedTrits = definition.creationRules.reduce(
        (total, rule) =>
          total +
          (selections[rule.id] ?? []).reduce((ruleTotal, optionId) => {
            const selected = rule.options.find((option) => option.id === optionId);
            return (
              ruleTotal +
              (selected?.grants.reduce((sum, grant) => sum + (grant.type === 'trits' ? grant.amount : 0), 0) ?? 0)
            );
          }, 0),
        0,
      );
      expect(character.trits).toBe(expectedTrits);
    }
  });

  it('can create a character from every selectable species option', () => {
    for (const definition of catalogSet.species) {
      for (const rule of definition.creationRules) {
        const maximum = rule.maxSelections ?? rule.count;
        if (maximum < 1) continue;
        for (const option of rule.options.filter((entry) => !entry.deprecated)) {
          if (rule.wholeSetCompensationOptionId === option.id) {
            const selections = selectionsFor(definition.id, false);
            selections[rule.id] = [option.id];
            expect(() =>
              createCharacter({
                speciesId: definition.id,
                name: `Вариант ${definition.name}`,
                age: null,
                personality: ['спокойный', 'наблюдательный'],
                selections,
              }),
            ).not.toThrow();
            continue;
          }
          const selectionCount = Math.max(rule.minSelections ?? rule.count, 1);
          const fillers = rule.options.filter((entry) => entry.id !== option.id).slice(0, selectionCount - 1);
          const selections = selectionsFor(definition.id, false);
          selections[rule.id] = [option.id, ...fillers.map((entry) => entry.id)];
          expect(() =>
            createCharacter({
              speciesId: definition.id,
              name: `Вариант ${definition.name}`,
              age: null,
              personality: ['спокойный', 'наблюдательный'],
              selections,
            }),
          ).not.toThrow();
        }
      }
    }
  });

  it('rejects creation selections that would install duplicate implants', () => {
    const guardian = catalogSet.species.find((entry) => entry.id === 'guardian')!;
    const rule = guardian.creationRules[0];
    const repeatedOption = rule.options[0];
    const selections = selectionsFor(guardian.id, false);
    selections[rule.id] = [repeatedOption.id, repeatedOption.id];
    expect(() =>
      createCharacter({
        speciesId: guardian.id,
        name: 'Повторный имплант',
        age: null,
        personality: ['спокойный', 'наблюдательный'],
        selections,
      }),
    ).toThrow(expect.objectContaining({ code: 'DUPLICATE_IMPLANT' }));
  });

  it('grants the Guardian whole-set compensation once and rejects mixed compensation choices', () => {
    const guardian = catalogSet.species.find((entry) => entry.id === 'guardian')!;
    const rule = guardian.creationRules[0];
    const selections = selectionsFor(guardian.id, true);
    const character = createCharacter({
      speciesId: guardian.id,
      name: 'Компенсация набора',
      age: null,
      personality: ['спокойный', 'наблюдательный'],
      selections,
    });

    expect(selections[rule.id]).toEqual(['compensation']);
    expect(character.trits).toBe(75);
    expect(character.implants.filter((implant) => implant.definitionId !== 'atp-converter')).toHaveLength(0);
    expect(() =>
      createCharacter({
        speciesId: guardian.id,
        name: 'Смешанный набор',
        age: null,
        personality: ['спокойный', 'наблюдательный'],
        selections: { ...selections, [rule.id]: ['compensation', rule.options[0].id] },
      }),
    ).toThrow(expect.objectContaining({ code: 'INVALID_CREATION_SELECTION_COUNT' }));
  });

  it('rejects the deprecated Alchemist compensation absent from its source card', () => {
    const alchemist = catalogSet.species.find((entry) => entry.id === 'alchemist')!;
    const rule = alchemist.creationRules[0];
    const deprecatedOption = rule.options.find((option) => option.deprecated)!;
    const selections = selectionsFor(alchemist.id, false);
    selections[rule.id] = [deprecatedOption.id];

    expect(() =>
      createCharacter({
        speciesId: alchemist.id,
        name: 'Алхимик',
        age: null,
        personality: ['любопытный', 'прагматичный'],
        selections,
      }),
    ).toThrow(expect.objectContaining({ code: 'UNKNOWN_CREATION_OPTION' }));
  });
});
