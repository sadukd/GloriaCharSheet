# Целевая архитектура

Стек: React, TypeScript strict, Vite, Tailwind, существующие UI-компоненты, Zustand, React Router HashRouter, Zod, Vitest, React Testing Library, PWA, GitHub Pages/Actions. Без сервера, аккаунтов, облака, E2E Playwright. Перестройка с переиспользованием, не переписывание работающего UI с нуля. Обратная совместимость текущих сохранений не требуется.

| ID | Обязательное ограничение |
|---|---|
| ARCH-001 | Чистый функциональный domain: обычные данные, иммутабельные детерминированные функции; без React, Zustand, DOM, времени, I/O. |
| ARCH-002 | Application координирует use cases по функциональности; без диспетчера, event bus, DI-контейнера. |
| ARCH-003 | Только инфраструктурный Repository обращается к LocalStorage. |
| ARCH-004 | Все игровые определения в JSON, один файл на категорию. |
| ARCH-005 | Немедленное сохранение успешной операции до публикации состояния в Zustand; ошибка не принимает новое состояние. |
| ARCH-006 | LibraryStore хранит индекс; CharacterStore только одного открытого персонажа, ID из маршрута. |
| ARCH-007 | Производные характеристики вычисляются по запросу, без общего кеша и сохранения результатов. |
| ARCH-008 | Универсальный wizard из creationRules, без отдельных компонентов для рас. |
| ARCH-009 | Feature-based UI; App только композиция и инициализация. |
| ARCH-010 | Многоуровневая валидация: UI ввод, domain инварианты, application результат, repository формат, loader ссылки. |
| ARCH-011 | Доменные исключения с кодом; предупреждения не блокируют разрешённые действия. |
| ARCH-012 | Фиксированные поля эффектов, условия списком AND, сумма затем произведение; специальные поля без привязки к ID. |
| ARCH-013 | Стабильные ID, актуальные каталоги для всех персонажей, deprecated вместо удаления используемых ID. |
| ARCH-014 | Автоматические проверки архитектуры, типов, каталогов, тестов и сборки в CI. |
| ARCH-015 | UI-001: визуальная и поведенческая совместимость существующих экранов. |

## Структура
```
src/
  app/
  domain/{character,organism,metabolism,inventory,combat,abilities,effects}/
  application/{library,character,organism,metabolism,inventory,combat,abilities,ports}/
  infrastructure/{storage,catalogs}/
  catalogs/{species,genes,implants,combinations,abilities,stats}.json
  store/
  features/{library,creation,dashboard,organism,inventory,abilities,profile}/
  shared/{ui,hooks,utils}/
```
Внутри application группировать commands/queries по смыслу, не создавать файл на каждую мелкую операцию. Domain не зависит от других слоёв. Application → domain; infrastructure → application ports/domain/catalogs; store → application/domain; features → store/application/domain/shared; shared не зависит от features; app композирует всё. Не импортировать внутренности других features. UI не вызывает мутирующие доменные операции в обход use case. Запретить циклы. Настроить ESLint и dependency-cruiser, включая внешние browser/React зависимости domain и прямой LocalStorage вне storage. Проверки иммутабельности и обходов дополнять тестами и аудитом.

## Модель
Character: id, speciesId, profile, organism, inventory, abilities, health, inspiration, speciesState, trits, day. Organism: geneIds, implants (экземпляры с состоянием), resources, environment. Inventory: discriminated union по типу и допустимому размещению; уникальные ID экземпляров. Не хранить нормы, прогноз, скорость, вместимость, активность зависимых имплантов, текстовое состояние брони. Схемы Zod переиспользовать, по возможности выводить TS-типы из схем; не допускать расхождения. Каталоги передавать явно. Доменные операции возвращают новое состояние либо бросают DomainError с кодом; исходное не меняют.

## Хранение
Ключи gloria-library-index, gloria-character-{uuid}, gloria-settings. Отдельные версии схемы индекса и сохранения; metadata id/name/speciesId/createdAt/updatedAt, при необходимости role/day для карточки. Async CharacterRepository: findAll (metadata), findById, save, delete. Сначала запись персонажа, затем обновление индекса; индекс восстанавливаем из валидных записей, повреждённая запись не блокирует остальные. LocalStorage не транзакционен: определить точку фиксации записи персонажа, при сбое индекса восстановить его, не сообщать ложный отказ уже записанной операции. Проверить ошибки quota и частичной записи. Последняя запись побеждает, без синхронизации вкладок и ревизий; индекс читать заново перед обновлением (не гарантирует атомарность). Старый gloria-character-v1 не мигрировать; не удалять произвольные ключи браузера. Несовместимый schemaVersion отклонять. Импорт при совпадении ID только замена после подтверждения; иначе добавить. Валидация до записи. Экспорт одного персонажа. Не вводить общий backup без согласования.

## Поток операции
UI → store/use case → domain → валидация → repository → обновление store. Сериализовать операции одного открытого персонажа, не применять устаревшие снимки. Черновики форм локальные; игровые действия сразу. При ошибке записи не принимать новый снимок; сообщить пользователю. Переключение персонажа после завершения записи. Маршруты #/, #/create, #/character/:id и /organism, /inventory, /abilities, /profile относительно персонажа. Неизвестный ID → библиотека.

## Вычисления
Сохранить пригодные части существующего движка и детализацию вкладов. Специализированные функции calculateDailyNeeds, calculateMovementSpeed, calculateNaturalArmor, calculateInventoryCapacity и т.п. вызывают общий механизм. Сначала определить активные источники/условия/замещения комбинаций, затем (base + sum(add)) × product(multiplier). Округление только в конце; конкретные правила округления открыты. Чистая сталь обнуляет Стабилит. Не путать усвоение с потребностью. Не вводить произвольный язык выражений. Проверять граф зависимостей имплантов на циклы и транзитивную блокировку.
