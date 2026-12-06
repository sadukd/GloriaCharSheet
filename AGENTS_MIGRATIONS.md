# Дополнение к корневому AGENTS.md — совместимость сохранений

Этот раздел необходимо перенести в существующий корневой AGENTS.md; отдельный файл не заменяет автоматически применяемые инструкции агента. Устранить конфликтующие прежние указания об отказе от совместимости: поддержка обязательна начиная с V2, не ранее.

## Save compatibility (mandatory)

Before modifying persistence, character schemas/types, creation, imports, exports or game state, read `docs/MIGRATIONS.md` and `docs/MIGRATIONS_IMPLEMENTATION_PLAN.md`. These requirements are mandatory.

- Determine whether each change affects persisted data, including its meaning, not only TypeScript types. Do not bump schemaVersion for UI, catalog balance or backward-compatible changes. appVersion is diagnostic only.
- Preserve compatibility from schema V2. For incompatible changes increment schemaVersion and add exactly the next forward transition. Do not rewrite published migrations or historical schemas. Use safe defaults for compatible additions, declarative transformations for simple migrations, pure functions only when needed. Never guess data mappings or silently discard data.
- Validate input, every transition and final result. Migrate entirely in memory before writing. Do not overwrite original data on failure. No backups, rollback or reverse migrations; do not implement these without user approval.
- Automatically migrate browser characters independently at startup and imported files before insertion. Isolate failures; keep original JSON exportable. Reject newer saves and protect writes against newer persisted versions. Keep repository as the only LocalStorage access point.
- Keep the library index rebuildable; never discard problematic character records when rebuilding it.
- Published catalog IDs are permanent. No deletion, renaming or ID migration. Always use current catalogs; preserve deprecated definitions for existing characters.
- For every new migration add tests of that transition. Retain existing tests. No separate historical fixture suite, generated historical tests or automated schema-diff checks. Run the existing project checks. Do not weaken them.
- Preserve existing UI style and architecture. Do not introduce unrelated features or dependencies. Raise unresolved semantic transformations rather than inventing game rules.
- In the completion report state whether the change is save-compatible, whether schemaVersion changed, which migration and tests were added, and which checks actually ran. Explicitly report unresolved risks.
