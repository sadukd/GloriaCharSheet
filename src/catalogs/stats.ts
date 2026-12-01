import type { StatDefinition } from '../domain/types';

const all: StatDefinition[] = [
  { id: 'dailyCalories', name: 'Калории в сутки', category: 'Метаболизм', unit: 'ккал/сут', keywords: ['питание', 'еда'], allowedOperations: ['add', 'multiply', 'override'], target: 'character' },
  { id: 'dailyElements', name: 'Элементы в сутки', category: 'Метаболизм', unit: 'г/сут', keywords: ['элементы', 'питание'], allowedOperations: ['add', 'multiply', 'override'], target: 'character' },
  { id: 'dailyStabilit', name: 'Стабилит в сутки', category: 'Метаболизм', unit: 'мг/сут', keywords: ['стабилит', 'импланты'], allowedOperations: ['add', 'multiply', 'override'], target: 'character' },
  { id: 'armorLevel', name: 'Уровень брони', category: 'Бой', unit: '', keywords: ['защита'], allowedOperations: ['add', 'override'], target: 'item' },
  { id: 'armorDurability', name: 'Прочность брони', category: 'Бой', unit: '', keywords: ['броня'], allowedOperations: ['add', 'override'], target: 'item' },
  { id: 'naturalArmorLevel', name: 'Уровень естественной брони', category: 'Бой', unit: '', keywords: ['защита', 'броня персонажа'], allowedOperations: ['add', 'override'], target: 'character' },
  { id: 'movementSpeed', name: 'Скорость', category: 'Движение', unit: 'клеток/действие', keywords: ['перемещение'], allowedOperations: ['add', 'multiply', 'override'], target: 'character' },
  ...(['S', 'M', 'L'] as const).map((size) => ({ id: `slots${size}`, name: `Слоты ${size}`, category: 'Инвентарь', unit: 'слот', keywords: ['вместимость'], allowedOperations: ['add', 'override'] as ('add' | 'override')[], target: 'item' as const })),
  { id: 'armorPenetration', name: 'Бронебойность', category: 'Бой', unit: '', keywords: ['оружие', 'бб'], allowedOperations: ['add', 'override'], target: 'item' },
  { id: 'optimalRange', name: 'Оптимальная дистанция', category: 'Бой', unit: 'м', keywords: ['дальность', 'оружие'], allowedOperations: ['add', 'multiply', 'override'], target: 'item' },
  { id: 'maxRange', name: 'Максимальная дистанция', category: 'Бой', unit: 'м', keywords: ['дальность', 'оружие'], allowedOperations: ['add', 'multiply', 'override'], target: 'item' },
];
export const statRegistry = Object.freeze(all);
