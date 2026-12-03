import type { Character, Resources } from '../../domain/types';
import { dailyNeeds } from '../../domain/effects/engine';
import type { CatalogSet } from '../catalogs';
import { endCombat } from '../abilities/commands';

export function getNeeds(character: Character, catalogs: CatalogSet) {
  return dailyNeeds({
    base: { calories: 2000, elementsG: 125, stabilitMg: 0 },
    character,
    genes: [...catalogs.genes],
    combinations: [...catalogs.combinations],
    implants: [...catalogs.implants],
    registry: [...catalogs.stats],
    abilities: [...catalogs.abilities],
  });
}

export type NeedsReport = ReturnType<typeof getNeeds>;

export function previewAdvanceDay(character: Character, catalogs: CatalogSet) {
  const result = getNeeds(character, catalogs);
  const next: Resources = {
    calories: character.resources.calories - result.needs.calories,
    elementsG: character.resources.elementsG - result.needs.elementsG,
    stabilitMg: character.resources.stabilitMg - result.needs.stabilitMg,
  };
  const depleted = (Object.keys(next) as (keyof Resources)[]).filter((key) => next[key] <= 0 && result.needs[key] > 0);
  return {
    needs: result.needs,
    next,
    depleted,
    warnings: result.warnings,
    unresolvedRules: result.unresolvedRules,
    canAdvance: result.unresolvedRules.length === 0,
  };
}

export function advanceDay(character: Character, catalogs: CatalogSet): Character {
  const preview = previewAdvanceDay(character, catalogs);
  if (!preview.canAdvance) return character;
  return endCombat({
    ...character,
    day: character.day + 1,
    resources: preview.next,
    skills: character.skills.map((skill) =>
      skill.resetTrigger === 'day' ? { ...skill, remainingUses: skill.maxUses } : skill,
    ),
  });
}
