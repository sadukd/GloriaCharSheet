import type { Character, Item } from '../types';

export type ArmorItem = Extract<Item, { type: 'armor' }>;

export function equippedArmor(items: readonly Item[]): ArmorItem[] {
  return items.filter((item): item is ArmorItem => item.type === 'armor' && item.location === 'equipped');
}

export function armorLevelTotal(
  character: Character,
  naturalArmorLevel = character.armorLevel,
  items: readonly Item[] = character.items,
): number {
  return naturalArmorLevel + equippedArmor(items).reduce((sum, armor) => sum + armor.armorLevel, 0);
}

export function armorDurabilityMaximum(
  character: Character,
  items: readonly Item[] = character.items,
  naturalMaximum = character.naturalArmorMaxDurability,
): number {
  return naturalMaximum + equippedArmor(items).reduce((sum, armor) => sum + armor.maxDurability, 0);
}
