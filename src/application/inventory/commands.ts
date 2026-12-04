import type { Character, Item, Resources } from '../../domain/types';
import { DomainError } from '../../domain/errors';
import { armorDurabilityMaximum } from '../../domain/combat/armor';
import { makeId } from '../shared/id';

export function setItemEquipped(character: Character, itemId: string, equipped: boolean): Character {
  const target = character.items.find((item) => item.id === itemId);
  if (!target) throw new DomainError('UNKNOWN_ITEM', `Предмет «${itemId}» не найден.`);
  if (target.type !== 'armor' && target.type !== 'equipment')
    throw new DomainError('ITEM_NOT_EQUIPPABLE', 'Надевать можно только броню и экипировку.');
  const items = character.items.map((item) => {
    if (item.id !== itemId || (item.type !== 'armor' && item.type !== 'equipment')) return item;
    return { ...item, size: null, location: equipped ? 'equipped' : 'slotless' } as Item;
  });
  const next = {
    ...character,
    items,
  };
  const maximum = armorDurabilityMaximum(character, items);
  return { ...next, armorPoolCurrent: Math.min(character.armorPoolCurrent, maximum) };
}

export function setArmorPool(character: Character, changes: { current?: number; naturalMaximum?: number }): Character {
  const naturalArmorMaxDurability = changes.naturalMaximum ?? character.naturalArmorMaxDurability;
  const maximum = armorDurabilityMaximum(character, character.items, naturalArmorMaxDurability);
  const initializePool =
    character.naturalArmorMaxDurability === 0 &&
    character.armorPoolCurrent === 0 &&
    changes.naturalMaximum !== undefined &&
    changes.naturalMaximum > 0;
  const current =
    changes.current ??
    (initializePool ? (changes.naturalMaximum ?? character.armorPoolCurrent) : character.armorPoolCurrent);
  if (
    !Number.isFinite(current) ||
    current < 0 ||
    !Number.isFinite(naturalArmorMaxDurability) ||
    naturalArmorMaxDurability < 0
  )
    throw new DomainError('INVALID_ARMOR_POOL', 'Прочность брони должна быть конечной и неотрицательной.');
  return { ...character, naturalArmorMaxDurability, armorPoolCurrent: Math.min(current, maximum) };
}

export function repairArmor(character: Character): Character {
  return {
    ...character,
    armorPoolCurrent: armorDurabilityMaximum(character),
  };
}

export function saveItem(character: Character, item: Item): Character {
  const exists = character.items.some((entry) => entry.id === item.id);
  let items: Item[];
  if (exists) {
    items = character.items.map((entry) => (entry.id === item.id ? item : entry));
  } else if (item.type === 'weapon' && item.ammo && item.ammo.max > 0) {
    const ammunition: Item = {
      id: makeId(),
      type: 'consumable',
      name: 'Патроны',
      description: `Тип: ${item.ammo.type ?? ''}`,
      size: null,
      location: 'slotless',
      quantity: item.ammo.max,
      resources: { calories: 0, elementsG: 0, stabilitMg: 0 },
      ammunitionType: item.ammo.type ?? '',
    };
    items = [...character.items, item, ammunition];
  } else {
    items = [...character.items, item];
  }
  const maximum = armorDurabilityMaximum(character, items);
  return {
    ...character,
    items,
    armorPoolCurrent: Math.min(character.armorPoolCurrent, maximum),
  };
}

export function adjustStackQuantity(character: Character, itemId: string, delta: number): Character {
  if (!Number.isInteger(delta))
    throw new DomainError('INVALID_ITEM_QUANTITY_CHANGE', 'Изменение количества должно быть целым числом.');
  const target = character.items.find((item) => item.id === itemId);
  if (!target) throw new DomainError('UNKNOWN_ITEM', `Предмет «${itemId}» не найден.`);
  if (target.type !== 'consumable' && target.type !== 'misc')
    throw new DomainError(
      'INVALID_ITEM_QUANTITY_CHANGE',
      'Количество можно менять только у расходников и предметов типа «Прочее».',
    );
  return {
    ...character,
    items: character.items.map((item) =>
      item.id === itemId && (item.type === 'consumable' || item.type === 'misc')
        ? { ...item, quantity: Math.max(0, (item.quantity ?? 1) + delta) }
        : item,
    ),
  };
}

export function fireWeapon(character: Character, itemId: string): Character {
  const weapon = character.items.find((item) => item.id === itemId);
  if (!weapon || weapon.type !== 'weapon') throw new DomainError('UNKNOWN_WEAPON', `Оружие «${itemId}» не найдено.`);
  if (!weapon.ammo || weapon.ammo.max === 0)
    throw new DomainError('WEAPON_HAS_NO_AMMO', 'Это оружие не использует боеприпасы.');
  if (weapon.ammo.current === 0) throw new DomainError('WEAPON_EMPTY', 'В оружии нет патронов. Перезарядите его.');
  return {
    ...character,
    items: character.items.map((item) =>
      item.id === itemId && item.type === 'weapon'
        ? { ...item, ammo: { ...item.ammo!, current: item.ammo!.current - 1 } }
        : item,
    ),
  };
}

export type ReloadResult = { success: true; character: Character } | { success: false; reason: string };
export function reloadWeapon(character: Character, itemId: string): ReloadResult {
  const weapon = character.items.find((item) => item.id === itemId);
  if (!weapon || weapon.type !== 'weapon' || !weapon.ammo || weapon.ammo.max === 0)
    return { success: false, reason: 'Оружие не использует боеприпасы.' };
  if (weapon.ammo.current > 0) return { success: false, reason: 'Перезарядка доступна, когда магазин пуст.' };
  const ammunition = character.items.find(
    (item) => item.type === 'consumable' && item.ammunitionType === (weapon.ammo!.type ?? ''),
  );
  if (!ammunition || (ammunition.quantity ?? 1) === 0)
    return { success: false, reason: `В инвентаре нет патронов типа «${weapon.ammo.type ?? ''}».` };
  const loaded = Math.min(weapon.ammo.max, ammunition.quantity ?? 1);
  return {
    success: true,
    character: {
      ...character,
      items: character.items.map((item) => {
        if (item.id === weapon.id && item.type === 'weapon')
          return { ...item, ammo: { ...item.ammo!, current: loaded } };
        if (item.id === ammunition.id && item.type === 'consumable')
          return { ...item, quantity: (item.quantity ?? 1) - loaded };
        return item;
      }),
    },
  };
}

export function removeItem(character: Character, itemId: string): Character {
  const items = character.items.filter((item) => item.id !== itemId);
  const maximum = armorDurabilityMaximum(character, items);
  return { ...character, items, armorPoolCurrent: Math.min(character.armorPoolCurrent, maximum) };
}

export type ConsumeResult = { success: true; character: Character } | { success: false; reason: string };
export function consumeItem(character: Character, itemId: string): ConsumeResult {
  const item = character.items.find(
    (entry): entry is Extract<Item, { type: 'consumable' }> => entry.id === itemId && entry.type === 'consumable',
  );
  if (!item) return { success: false, reason: 'Расходник не найден или уже использован.' };
  if (item.ammunitionType !== undefined)
    return { success: false, reason: 'Боеприпасы расходуются при стрельбе или перезарядке.' };
  if ((item.quantity ?? 1) === 0) return { success: false, reason: 'Количество расходника равно нулю.' };
  const resources: Resources = {
    calories: character.resources.calories + item.resources.calories,
    elementsG: character.resources.elementsG + item.resources.elementsG,
    stabilitMg: character.resources.stabilitMg + item.resources.stabilitMg,
  };
  return {
    success: true,
    character: {
      ...character,
      resources,
      items: character.items.map((entry) =>
        entry.id === item.id && entry.type === 'consumable' ? { ...entry, quantity: (entry.quantity ?? 1) - 1 } : entry,
      ),
    },
  };
}
