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
  id: Id;
  statId: Id;
  operation: Operation;
  value: number;
  // Target inferred from registry and owning entity; explicit itemId when necessary.
  itemId?: Id;
  // All listed conditions must be true; an absent or empty list means always active.
  conditions?: ('fullSun' | 'hibernation' | 'notHibernation')[];
}
interface Named {
  id: Id;
  name: string;
  description: string;
  deprecated?: boolean;
}
type Trait = Named & { type: 'descriptive' };
type Aspect = Named;
type Skill = Named & { type: 'descriptive'; maxUses: number; remainingUses: number; resetTrigger: ResetTrigger };
interface BaseItem extends Named {
  quantity?: number; // nonnegative stack count; 0 remains in inventory; does not change slot occupancy
  traits?: Trait[]; // player-authored, descriptive only
  size: Size | null;
  location: Location;
  notes?: string;
}
type Item = BaseItem &
  (
    | { type: 'weapon'; armorPenetration: number; ammo?: { current: number; max: number; type?: string }; ranges?: number[] }
    | { type: 'armor'; armorLevel: number; durability: number; maxDurability: number; providedSlots?: SlotCapacity }
    | { type: 'equipment'; providedSlots: SlotCapacity }
    | { type: 'consumable'; resources: Resources; ammunitionType?: string }
    | { type: 'misc' }
  );
interface InstalledImplant {
  id: Id;
  definitionId: Id;
  disabled: boolean;
}
interface Symbiote {
  id: Id;
  name: string;
  description: string;
  dailyCalories: number;
  dailyElementsG: number;
}
interface Character {
  schemaVersion: 2;
  id: Id;
  profile: {
    name: string;
    age: number | null;
    speciesId: Id;
    role: string;
    combatStyle: string;
    personality: string[];
    backstory: string;
  };
  trits: number;
  day: number;
  armorLevel: number; // manually tracked character armor
  naturalArmorMaxDurability: number; // natural armor contribution to the shared durability maximum
  armorPoolCurrent: number; // manually edited current durability shared by natural and worn armor
  resources: Resources;
  inspiration: { general: number; aspect: number };
  health: { currentHp: number; maxHp: number; critical: boolean; status: string; notes: string };
  geneIds: Id[];
  implants: InstalledImplant[];
  symbiotes: Symbiote[]; // user-authored, descriptive abilities and daily upkeep
  items: Item[];
  aspects: Aspect[];
  skills: Skill[];
  environment: { fullSun: boolean; hibernation: boolean };
  speciesState: Record<string, number>;
}
```

Сохранения v2 без поля `type` у навыка импортируются как `descriptive`; старые вычисляемые навыки преобразуются в описательный текст с сохранением данных эффектов, которые больше не исполняются. Новые навыки только описательные. `ranges` сохраняет исходное количество дистанций, не интерпретирует третью дистанцию без правил. Состояние `blocked` вычисляется. Установленные импланты хранят флаг `disabled`; отключённый имплант не расходует Стабилит. Для совместимости поле `symbiotes` по умолчанию пустое при импорте прежних сохранений v2. Расход симбиотов учитывается как суточные калории и элементы и показывается отдельными источниками; их способности не исполняются.

## Каталоги

```ts
interface StatDefinition {
  id: Id;
  name: string;
  category: string;
  unit: string;
  keywords: string[];
  allowedOperations: Operation[];
  target: EffectTarget;
}
interface GeneDefinition extends Named {
  category: string;
  effects: Effect[];
}
interface ImplantDefinition extends Named {
  category: string;
  dailyStabilitMg: number | null;
  effects: Effect[];
  dependencies: Id[];
}
interface GeneCombination extends Named {
  requiredAll: Id[];
  requiredAny?: Id[];
  effects: Effect[];
  replacesEffectIds?: Id[];
}
interface SpeciesDefinition extends Named {
  innateGeneIds: Id[];
  innateImplantIds: Id[];
  personalityTraits: string[];
  abilityIds: Id[];
  initialSpeciesState: Record<string, number>;
  creationRules: {
    id: Id;
    title: string;
    description?: string;
    count: number;
    minSelections?: number;
    maxSelections?: number;
    wholeSetCompensationOptionId?: Id; // this option replaces the entire required selection set
    options: { id: Id; label: string; description?: string; deprecated?: boolean; grants: CreationGrant[] }[];
  }[];
  unresolvedRules: { id: Id; text: string; questionId: Id }[];
  geneExchange?: { maxRemovals: number; removalMultiple: number; grantsPerMultiple: number };
}
type CreationGrant =
  | { type: 'gene' | 'implant'; id: Id }
  | { type: 'trits'; amount: number }
  | { type: 'resource'; values: Partial<Resources> }
  | { type: 'speciesState'; id: Id; amount: number };
```

Эффекты имеют стабильный ID; комбинации генов ссылаются на ID замещаемых эффектов. Полные исходные описания сохраняются, даже если числовой эффект не реализован. Реестр включает dailyCalories, dailyElements, dailyStabilit, armorLevel, armorDurability, naturalArmorLevel, movementSpeed, slotsS/M/L, armorPenetration, optimalRange, maxRange. Разделять показатели предмета и персонажа; не позволять аспекту менять произвольное оружие без выбора цели.

## Представление инвентаря

У всех предметов могут быть пользовательские `traits` с именем и описанием; они только описательные и не участвуют в механических расчётах. `quantity` — неотрицательное количество стека; при достижении 0 предмет сохраняется. Для предметов типа `misc` используется общее поле `description`, отдельного поля `details` нет. У оружия с боеприпасами показываются дистанции и доступны выстрел/перезарядка; выстрел расходует один патрон, а перезарядка пустого магазина списывает из инвентаря до максимума или до доступного количества патронов типа `ammunitionType`. Оружие без боеприпасов не имеет поля дистанции, а внутренние `optimalRange` и `maxRange` равны 1.

В MVP хранить список экземпляров с размещением, вычислять группы слотов по размеру. Конкретные пронумерованные позиции не нужны, если мастер не требует привязки к подсумку. Предмет с size=null занимает ноль; надетый предмет занимает ноль; stored с размером занимает один. При переполнении сохранять все предметы и отображать превышение. Патроны в упаковке — один предмет; отдельное число количества допустимо для отображения, не равно числу слотов.

## Пример сохранения (сокращённый фрагмент)

```json
{
  "schemaVersion": 2,
  "id": "amanar-example",
  "resources": { "calories": 2700, "elementsG": 510, "stabilitMg": 16 },
  "geneIds": ["exothermy"],
  "implants": [{ "id": "implant-1", "definitionId": "atp-converter", "disabled": false }],
  "items": [
    {
      "id": "food-1",
      "name": "Сухой паёк",
      "description": "",
      "type": "consumable",
      "size": "S",
      "location": "stored",
      "resources": { "calories": 500, "elementsG": 50, "stabilitMg": 0 }
    }
  ]
}
```

Фрагмент не является полноценным импортируемым листом. Полный fixture создаётся при реализации, включая все базовые гены и предметы Аманара. Не сохранять calculatedDailyNeeds, capacity, blocked или итоги Effect Engine. Пользовательские сущности встраивать целиком; ссылки на встроенные каталоги валидировать. Неизвестная версия или ID — понятная ошибка без замены текущего листа; миграции только известные и тестируемые.
