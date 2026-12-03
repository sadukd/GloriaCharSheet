import type { Character } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import { armorDurabilityMaximum, armorLevelTotal } from '../../domain/combat/armor';

export function applyDamage(
  character: Character,
  armorPenetration: number,
  naturalArmorLevel = character.armorLevel,
): Character {
  if (!Number.isFinite(armorPenetration) || armorPenetration < 0)
    throw new DomainError('INVALID_ARMOR_PENETRATION', 'Бронебойность должна быть конечным неотрицательным числом.');
  const armorLevel = armorLevelTotal(character, naturalArmorLevel);
  const maximum = armorDurabilityMaximum(character);
  const current = Math.min(character.armorPoolCurrent, maximum);
  if (current > 0) {
    if (armorPenetration < armorLevel)
      return current === character.armorPoolCurrent ? character : { ...character, armorPoolCurrent: current };
    return { ...character, armorPoolCurrent: current - 1 };
  }
  const currentHp = Math.max(0, character.health.currentHp - 1);
  return {
    ...character,
    armorPoolCurrent: current,
    health: { ...character.health, currentHp, critical: currentHp === 0 },
  };
}
