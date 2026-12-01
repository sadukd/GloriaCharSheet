# Архитектура

## Стек
TypeScript strict, React, Vite, Tailwind CSS, shadcn/ui, Zustand, React Router (HashRouter), Zod, Vitest, LocalStorage, PWA, GitHub Actions/Pages. Сервер отсутствует.

## Границы модулей
```text
src/
  app/                 bootstrap, router, providers
  domain/
    character/         aggregate, invariants
    species/           creation rules
    genetics/          genes, combinations
    implants/          definitions, dependency resolution
    inventory/         item types, capacity, placement
    metabolism/        daily needs, balances
    effects/           conditions, effect resolution
    stats/             registry, value validation
    traits/ aspects/ skills/ inspiration/
  application/         commands, previews, orchestration
  catalogs/            validated built-in JSON
  infrastructure/      storage, import/export, migrations
  store/               Zustand adapter
  pages/               five routes, creation screen
  components/          shared editors, search, dialogs
public/
tests/
docs/
.github/workflows/
```
Структура ориентировочная: не создавать пустые модули. Domain не импортирует React, Zustand, DOM, storage или инфраструктуру. Application вызывает Domain и принимает каталоги явно. Store выполняет команды и сохраняет результат через адаптер. UI отображает селекторы и отправляет команды, но не считает правила. Catalogs поставляют данные, а не состояние игрока.

## Поток данных
UI → команда → проверка входа → чистая доменная операция → новое состояние → store → автосохранение → UI. Вычисляемый снимок `DerivedCharacter` строится из состояния и каталогов; при необходимости мемоизируется. Не сохранять его в JSON. При подтверждении разрушительной операции сначала выполнить чистый preview, затем применить команду к актуальному состоянию; устаревший preview пересчитать.

## Прикладные операции
`createCharacter`, `updateProfile`, `addGene`, `removeGene`, `installImplant`, `removeImplant`, `addItem`, `updateItem`, `removeItem`, `equipItem`, `unequipItem`, `consumeItem`, `useSkill`, `endSkillEffect` (рабочее допущение), `advanceDay`, `endCombat`, `startSession`, `adjustResource`, `adjustInspiration`, `importCharacter`, `exportCharacter`.
Команды возвращают типизированный результат: успех с новым состоянием и предупреждениями либо ошибка без мутации. Не делать общий event bus или event sourcing: достаточно прямых команд и чистых функций. Многошаговые изменения атомарны на уровне состояния.

## Effect Engine
Реестр характеристик определяет цель, единицу и разрешённые операции. Сбор эффектов учитывает источник, активность, условия, замещения комбинациями. Результат включает итог и разбивку вкладов. Для предметных эффектов конкретный экземпляр идентифицируется ID. Эффекты расходников на текущие ресурсы — одноразовые операции, а не постоянные модификаторы. Спорные приоритеты см. GAME_RULES.md.

## Persistence
Версионированная схема Zod; parse → migrate → validate references → preview replacement → commit. Экспорт Blob JSON, импорт файла через file input. Адаптер LocalStorage обрабатывает ошибки доступа/квоты; состояние не теряется в памяти при ошибке записи, пользователю предлагается экспорт. Один текущий лист — рабочее ограничение, не запрет на будущие профили. Изоляция ключа хранения по приложению; никакой загрузки пользовательских данных на сервер.

## Развёртывание
Vite base соответствует фактическому пути Pages; HashRouter без серверных rewrite. Manifest, иконки, service worker и asset URLs учитывают base. PWA кеширует приложение и каталоги, не подменяет пользовательские сохранения. CI: npm ci → typecheck → test → build → upload artifact → deploy Pages (только разрешённая ветка). Имя владельца/репозитория не хардкодить. Не публиковать без явного поручения. Проверить вложенный путь, обновление SW и офлайн-перезагрузку после кеширования.

## Тестирование
Чистые unit-тесты для правил; интеграционные тесты команд и сериализации; smoke-тест интерфейса на узком и широком экране. Не требовать сложной инфраструктуры тестов для MVP. Матрица приёмки — REQUIREMENTS.md и ROADMAP.md.
