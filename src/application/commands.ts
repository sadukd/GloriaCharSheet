import type { Character, Item, Resources } from '../domain/types';
import { genes, geneCombinations } from '../catalogs/genes';
import { implants } from '../catalogs/implants';
import { species } from '../catalogs/species';
import { statRegistry } from '../catalogs/stats';
import { dailyNeeds } from '../domain/effects/engine';

const makeId = () => globalThis.crypto?.randomUUID?.() ?? `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export interface CharacterCreation {
  speciesId?: string;
  name: string;
  age: number | null;
  personality: string[];
  backstory?: string;
  extraGene: string | null;
  geneticCompensation: boolean;
  selectedImplant: string | null;
  implantCompensation: boolean;
  neurocomputer: boolean;
}

export function createCharacter(input: CharacterCreation): Character {
  const selectedSpecies = species.find((entry) => entry.id === (input.speciesId ?? 'siphon'));
  if (!selectedSpecies) throw new Error(`Неизвестный вид персонажа: ${input.speciesId ?? 'siphon'}`);
  if (!input.name.trim()) throw new Error('Укажите имя персонажа.');
  if (input.age !== null && input.age < 0) throw new Error('Возраст не может быть отрицательным.');
  if (input.personality.map((trait) => trait.trim()).filter(Boolean).length < 2) throw new Error('Для создания персонажа укажите минимум две типичные черты характера.');
  if (!input.geneticCompensation && !input.extraGene) throw new Error('Выберите дополнительный ген или компенсацию тритами.');
  if (!input.implantCompensation && !input.selectedImplant) throw new Error('Выберите имплант или компенсацию тритами.');
  if (input.extraGene && !input.geneticCompensation && !selectedSpecies.optionalGeneIds.includes(input.extraGene)) throw new Error(`Ген недоступен при создании вида «${selectedSpecies.name}».`);
  if (input.selectedImplant && !input.implantCompensation && !selectedSpecies.optionalImplantIds.includes(input.selectedImplant)) throw new Error(`Имплант недоступен при создании вида «${selectedSpecies.name}».`);
  const geneIds: string[] = [...selectedSpecies.baseGeneIds];
  if (input.extraGene && !input.geneticCompensation) geneIds.push(input.extraGene);
  const installed = [{ id: makeId(), definitionId: selectedSpecies.creationChoices.alwaysInstall, disabled: false }];
  if (input.selectedImplant && !input.implantCompensation) installed.push({ id: makeId(), definitionId: input.selectedImplant, disabled: false });
  if (input.neurocomputer) installed.push({ id: makeId(), definitionId: selectedSpecies.creationChoices.optionalNeurocomputer, disabled: false });
  const character: Character = {
    schemaVersion: 2, id: makeId(), armorLevel: 0,
    profile: { name: input.name, age: input.age, speciesId: selectedSpecies.id, role: '', combatStyle: '', personality: input.personality.map((trait) => trait.trim()).filter(Boolean), backstory: input.backstory ?? '' },
    trits: (input.geneticCompensation ? selectedSpecies.creationChoices.geneticAlternativeTrits : 0) + (input.implantCompensation ? selectedSpecies.creationChoices.implantAlternativeTrits : 0), day: 1,
    resources: { calories: 0, elementsG: 0, stabilitMg: 0 }, inspiration: { general: 0, aspect: 0 },
    health: { currentHp: 1, maxHp: 1, critical: false, status: '', notes: '' }, geneIds, implants: installed, items: [], aspects: [], skills: [],
    environment: { fullSun: false, hibernation: false },
  };
  const needs = getNeeds(character).needs;
  character.resources = { calories: needs.calories * 2, elementsG: needs.elementsG * 2, stabilitMg: needs.stabilitMg * 2 };
  return character;
}

export function createSiphon(input: CharacterCreation): Character { return createCharacter({ ...input, speciesId: 'siphon' }); }

export function getNeeds(character: Character) {
  const base = species.find((entry) => entry.id === character.profile.speciesId)?.dailyBase ?? { calories: 2000, elementsG: 125, stabilitMg: 0 };
  return dailyNeeds({ base, character, genes, combinations: geneCombinations, implants, registry: [...statRegistry] });
}

export function previewAdvanceDay(character: Character) {
  const result = getNeeds(character);
  const next: Resources = {
    calories: character.resources.calories - result.needs.calories,
    elementsG: character.resources.elementsG - result.needs.elementsG,
    stabilitMg: character.resources.stabilitMg - result.needs.stabilitMg,
  };
  const depleted = (Object.keys(next) as (keyof Resources)[]).filter((key) => next[key] <= 0 && result.needs[key] > 0);
  return { needs: result.needs, next, depleted, warnings: result.warnings };
}

export function setGameDay(character: Character, day: number): Character {
  return Number.isInteger(day) && day > 0 ? { ...character, day } : character;
}

export function setItemEquipped(character: Character, itemId: string, equipped: boolean): Character {
  return { ...character, items: character.items.map((item) => {
    if (item.id !== itemId || (item.type !== 'armor' && item.type !== 'equipment')) return item;
    return { ...item, size: null, location: equipped ? 'equipped' : 'slotless' } as Item;
  }) };
}

export function setImplantDisabled(character: Character, instanceId: string, disabled: boolean): Character {
  return { ...character, implants: character.implants.map((implant) => implant.id === instanceId ? { ...implant, disabled } : implant) };
}

export function applyDamage(character: Character, armorPenetration: number): Character {
  if (!Number.isFinite(armorPenetration) || armorPenetration < 0) return character;
  const armor = character.items.find((item): item is Extract<Item, { type: 'armor' }> => item.type === 'armor' && item.location === 'equipped' && item.durability > 0);
  if (armor) {
    if (armorPenetration < armor.armorLevel) return character;
    return { ...character, items: character.items.map((item) => item.id === armor.id && item.type === 'armor' ? { ...item, durability: Math.max(0, item.durability - 1) } : item) };
  }
  const currentHp = Math.max(0, character.health.currentHp - 1);
  return { ...character, health: { ...character.health, currentHp, critical: currentHp === 0 } };
}

export function restoreHealthAndArmor(character: Character): Character {
  return {
    ...character,
    health: { ...character.health, currentHp: character.health.maxHp, critical: false },
    items: character.items.map((item) => item.type === 'armor' ? { ...item, durability: item.maxDurability } : item),
  };
}

export function advanceDay(character: Character): Character {
  const preview = previewAdvanceDay(character);
  return { ...character, day: character.day + 1, resources: preview.next, skills: character.skills.map((skill) => skill.resetTrigger === 'day' ? { ...skill, remainingUses: skill.maxUses } : skill) };
}

export function useSkill(character: Character, skillId: string): Character {
  const target = character.skills.find((skill) => skill.id === skillId);
  if (!target || target.remainingUses <= 0) return character;
  return { ...character, skills: character.skills.map((skill) => skill.id !== skillId ? skill : {
    ...skill,
    remainingUses: skill.remainingUses > 0 ? skill.remainingUses - 1 : skill.remainingUses,
  }) };
}

export function endCombat(character: Character): Character {
  return { ...character, skills: character.skills.map((skill) => skill.resetTrigger === 'combat' ? { ...skill, remainingUses: skill.maxUses } : skill) };
}

export function startSession(character: Character): Character {
  return { ...character, inspiration: { ...character.inspiration, aspect: 2 } };
}

export function removeItem(character: Character, itemId: string): Character {
  const aspects = character.aspects;
  return { ...character, items: character.items.filter((item) => item.id !== itemId), aspects };
}

export type ConsumeResult = { success: true; character: Character } | { success: false; reason: string };
export function consumeItem(character: Character, itemId: string): ConsumeResult {
  const item = character.items.find((entry): entry is Extract<Item, { type: 'consumable' }> => entry.id === itemId && entry.type === 'consumable');
  if (!item) return { success: false, reason: 'Расходник не найден или уже использован.' };
  return { success: true, character: {
    ...character,
    resources: { calories: character.resources.calories + item.resources.calories, elementsG: character.resources.elementsG + item.resources.elementsG, stabilitMg: character.resources.stabilitMg + item.resources.stabilitMg },
    items: character.items.flatMap((entry) => entry.id !== item.id ? [entry] : (entry.quantity ?? 1) > 1 ? [{ ...entry, quantity: (entry.quantity ?? 1) - 1 }] : []),
  } };
}
