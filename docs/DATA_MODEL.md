# Модель данных и формат сохранения

Контракт сохранения v2, соответствующий текущим моделям `src/domain/types.ts` и Zod-схеме. Имена английские, интерфейс русский. Числа конечные; счётчики, слоты и лимиты — целые неотрицательные; внутренние запасы допускают минус. ID стабильные уникальные строки; номера PDF не использовать как ID.

```ts
type Id = string;
type Size = 'S' | 'M' | 'L';
type SlotCapacity = Record<Size, number>;
type Resources = { calories: number; elementsG: number; stabilitMg: number };
type Location = 'stored' | 'equipped' | 'slotless';
type ResetTrigger = 'combat' | 'day';
type Operation = 'add' | 'multiply' | 'override';
type EffectTarget = 'character' | 'item';
interface Effect {
  statId: Id;
  operation: Operation;
  value: number;
  // Target inferred from registry and owning entity; explicit itemId when necessary.
  itemId?: Id;
  condition?: 'fullSun' | 'hibernation' | 'notHibernation';
}
interface Named { id: Id; name: string; description: string }
type Trait = Named & (
  | { type: 'descriptive' }
  | { type: 'computational'; effects: Effect[] }
);
type Aspect = Named;
type Skill = Named & { maxUses: number; remainingUses: number; resetTrigger: ResetTrigger };
type ItemTrait = { id: Id; name: string; description: string };
interface BaseItem extends Named {
  quantity?: number; // units inside one container; does not change slot occupancy
  size: Size | null;
  location: Location;
  traits?: ItemTrait[]; // descriptive only; no computed effects
  notes?: string;
}
type Item = BaseItem & (
  | { type: 'weapon'; armorPenetration: number; ammo?: { current: number; max: number }; ranges?: number[] }
  | { type: 'armor'; armorLevel: number; durability: number; maxDurability: number; providedSlots?: SlotCapacity }
  | { type: 'equipment'; providedSlots: SlotCapacity }
  | { type: 'consumable'; resources: Resources }
  | { type: 'misc'; details?: string }
);
interface InstalledImplant { id: Id; definitionId: Id; disabled: boolean }
interface Character {
  schemaVersion: 2;
  id: Id;
  profile: { name: string; age: number | null; speciesId: Id; role: string; combatStyle: string; personality: string[]; backstory: string };
  trits: number;
  day: number;
  armorLevel: number; // manually tracked character armor
  resources: Resources;
  inspiration: { general: number; aspect: number };
  health: { currentHp: number; maxHp: number; critical: boolean; status: string; notes: string };
  geneIds: Id[];
  implants: InstalledImplant[];
  items: Item[];
  aspects: Aspect[];
  skills: Skill[];
  environment: { fullSun: boolean; hibernation: boolean };
}
```
`isActive`, `manualEffectsEnabled`, quantity, условные флаги и ручное состояние отключения имплантов — технические поля MVP. Не добавлять таймеры длительности навыков. `ranges` сохраняет исходное количество дистанций, не интерпретирует третью дистанцию без правил. Состояние `blocked` вычисляется. Временное отключение хранится до уточнения восстановления; не придумывать автоматическое восстановление.

## Каталоги
```ts
interface StatDefinition {
  id: Id; name: string; category: string; unit: string;
  keywords: string[]; allowedOperations: Operation[]; target: EffectTarget;
}
interface GeneDefinition extends Named { category: string; effects: Effect[] }
interface ImplantDefinition extends Named {
  category: string; dailyStabilitMg: number; effects: Effect[]; dependencies: Id[];
}
interface GeneCombination extends Named {
  requiredAll: Id[]; requiredAny?: Id[]; effects: Effect[];
  replacesEffectIds?: Id[];
}
interface SpeciesDefinition extends Named {
  baseGeneIds: Id[]; optionalGeneIds: Id[]; optionalImplantIds: Id[];
  creationChoices: { geneticAlternativeTrits: number; implantAlternativeTrits: number; alwaysInstall: Id; optionalNeurocomputer: Id };
  dailyBase: Resources;
}
```
Эффекты имеют стабильный ID; комбинации генов ссылаются на ID замещаемых эффектов. Полные исходные описания сохраняются, даже если числовой эффект не реализован. Реестр включает dailyCalories, dailyElements, dailyStabilit, armorLevel, armorDurability, naturalArmorLevel, movementSpeed, slotsS/M/L, armorPenetration, optimalRange, maxRange. Разделять показатели предмета и персонажа; не позволять аспекту менять произвольное оружие без выбора цели.

## Представление инвентаря
В MVP хранить список экземпляров с размещением, вычислять группы слотов по размеру. Конкретные пронумерованные позиции не нужны, если мастер не требует привязки к подсумку. Предмет с size=null занимает ноль; надетый предмет занимает ноль; stored с размером занимает один. При переполнении сохранять все предметы и отображать превышение. Патроны в упаковке — один предмет; отдельное число количества допустимо для отображения, не равно числу слотов.

## Пример сохранения (сокращённый фрагмент)
```json
{
  "schemaVersion": 2,
  "id": "amanar-example",
  "resources": { "calories": 2700, "elementsG": 510, "stabilitMg": 16 },
  "geneIds": ["exothermy"],
  "implants": [{"id":"implant-1","definitionId":"atp_converter","disabled":false}],
  "items": [{"id":"food-1","name":"Сухой паёк","description":"","type":"consumable","size":"S","location":"stored","traits":[],"resources":{"calories":500,"elementsG":50,"stabilitMg":0}}]
}
```
Фрагмент не является полноценным импортируемым листом. Полный fixture создаётся при реализации, включая все базовые гены и предметы Аманара. Не сохранять calculatedDailyNeeds, capacity, blocked или итоги Effect Engine. Пользовательские сущности встраивать целиком; ссылки на встроенные каталоги валидировать. Неизвестная версия или ID — понятная ошибка без замены текущего листа; миграции только известные и тестируемые.
