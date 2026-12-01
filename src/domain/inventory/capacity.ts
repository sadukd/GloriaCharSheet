import type { Character, Item, Size, SlotCapacity } from '../types';
import { deriveItemStats } from '../effects/engine';
import type { StatDefinition } from '../types';

export function inventoryCapacity(character: Character, registry: StatDefinition[], extraCapacity: Partial<SlotCapacity> = {}): SlotCapacity {
  const capacity: SlotCapacity = { S: extraCapacity.S ?? 0, M: extraCapacity.M ?? 0, L: extraCapacity.L ?? 0 };
  for (const item of character.items) {
    const active = item.location === 'equipped' && (item.type === 'equipment' || item.type === 'armor');
    if (!active) continue;
    const derived = deriveItemStats(character, item.id, registry);
    for (const size of ['S', 'M', 'L'] as const) capacity[size] += derived[`slots${size}`]?.value ?? 0;
  }
  return capacity;
}

export function inventoryOccupancy(items: Item[]): SlotCapacity {
  const occupied: SlotCapacity = { S: 0, M: 0, L: 0 };
  for (const item of items) if (item.location === 'stored' && item.size) occupied[item.size] += 1;
  return occupied;
}

export function inventoryStatus(character: Character, registry: StatDefinition[], extraCapacity: Partial<SlotCapacity> = {}) {
  const capacity = inventoryCapacity(character, registry, extraCapacity);
  const occupied = inventoryOccupancy(character.items);
  const overflow = (['S', 'M', 'L'] as Size[]).flatMap((size) => occupied[size] > capacity[size] ? [{ size, by: occupied[size] - capacity[size] }] : []);
  return { capacity, occupied, overflow };
}
