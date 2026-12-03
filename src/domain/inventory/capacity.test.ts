import { describe, expect, it } from 'vitest';
import { inventoryStatus } from './capacity';
import { createCommands } from '../../application/commands';
import { catalogSet, statRegistry } from '../../infrastructure/catalogs';
const { createSiphon, setItemEquipped } = createCommands(catalogSet);
import type { Character, Item } from '../types';

const base = createSiphon({
  name: 'Инвентарь',
  age: null,
  personality: ['спокойный', 'внимательный'],
  extraGene: null,
  geneticCompensation: true,
  selectedImplant: null,
  implantCompensation: true,
  neurocomputer: false,
});
const item = (id: string, overrides: Partial<Item> = {}): Item =>
  ({
    id,
    name: id,
    description: '',
    type: 'misc',
    size: 'S',
    location: 'stored',
    quantity: 1,
    details: '',
    ...overrides,
  }) as Item;

describe('inventory slot rules', () => {
  it('counts stored objects once and takes capacity from worn equipment', () => {
    const character: Character = {
      ...base,
      items: [
        item('harness', { type: 'equipment', size: null, location: 'equipped', providedSlots: { S: 5, M: 2, L: 0 } }),
        item('cloak', { type: 'equipment', size: null, location: 'equipped', providedSlots: { S: 0, M: 0, L: 0 } }),
        ...Array.from({ length: 4 }, (_, index) => item(`s-${index}`, { size: 'S' })),
        ...Array.from({ length: 2 }, (_, index) => item(`m-${index}`, { size: 'M' })),
      ],
    };
    expect(inventoryStatus(character, [...statRegistry])).toEqual({
      capacity: { S: 5, M: 2, L: 0 },
      occupied: { S: 4, M: 2, L: 0 },
      overflow: [],
    });
    const withoutHarness = {
      ...character,
      items: character.items.map((entry) =>
        entry.id === 'harness' ? { ...entry, location: 'stored' as const } : entry,
      ),
    };
    const afterUnequip = inventoryStatus(withoutHarness, [...statRegistry]);
    expect(afterUnequip.overflow).toContainEqual({ size: 'S', by: 4 });
    expect(withoutHarness.items).toHaveLength(character.items.length);
  });

  it('does not let container quantity consume extra slots', () => {
    const result = inventoryStatus({ ...base, items: [item('ammo-box', { quantity: 50, size: 'M' })] }, [
      ...statRegistry,
    ]);
    expect(result.occupied.M).toBe(1);
  });

  it('counts capacity only from equipped armor and equipment', () => {
    const harness = item('harness', {
      type: 'equipment',
      size: null,
      location: 'equipped',
      providedSlots: { S: 3, M: 1, L: 0 },
    });
    const weapon = item('weapon', {
      type: 'weapon',
      size: 'S',
      location: 'stored',
      armorPenetration: 1,
      ranges: [2, 4],
    });
    expect(inventoryStatus({ ...base, items: [harness, weapon] }, [...statRegistry]).capacity).toEqual({
      S: 3,
      M: 1,
      L: 0,
    });
  });

  it('moves the same equipment instance between slotless and equipped placement', () => {
    const vest = item('vest', {
      type: 'equipment',
      size: null,
      location: 'slotless',
      providedSlots: { S: 4, M: 2, L: 0 },
    });
    const character = { ...base, items: [vest] };
    const equipped = setItemEquipped(character, 'vest', true);
    expect(equipped.items).toHaveLength(1);
    expect(equipped.items[0]).toMatchObject({ id: 'vest', location: 'equipped', size: null });
    expect(inventoryStatus(equipped, [...statRegistry]).capacity).toEqual({ S: 4, M: 2, L: 0 });
    const removed = setItemEquipped(equipped, 'vest', false);
    expect(removed.items).toHaveLength(1);
    expect(removed.items[0]).toMatchObject({ id: 'vest', location: 'slotless', size: null });
  });
});
