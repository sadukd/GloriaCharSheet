import type { ReactNode } from 'react';
import type { Character, SpeciesDefinition } from '../domain/types';

type Section = { id: string; label: string; icon: string };

export function AppShell({
  character,
  routeCharacterId,
  section,
  sectionLabel,
  species,
  sections,
  saveError,
  saveErrorMessage,
  content,
}: {
  character: Character | null;
  routeCharacterId: string | null;
  section: string;
  sectionLabel: string;
  species: readonly SpeciesDefinition[];
  sections: readonly Section[];
  saveError: boolean;
  saveErrorMessage: string | null;
  content: ReactNode;
}) {
  const speciesName = species.find((entry) => entry.id === character?.profile.speciesId)?.name ?? 'Неизвестный вид';
  const sectionHref = (id: string) => (character ? `#/character/${character.id}/${id}` : '#/library');

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#/library" aria-label="Библиотека">
          <span className="brand-mark">G</span>
          <span>
            GLORIA <small>CHARACTER SYSTEM</small>
          </span>
        </a>
        <div className="nav-caption">{routeCharacterId ? 'ЛИСТ ПЕРСОНАЖА' : 'БИБЛИОТЕКА'}</div>
        <nav aria-label="Разделы листа">
          <a href="#/library" className={section === 'library' ? 'nav-item active' : 'nav-item'}>
            <span className="nav-icon">▣</span>Библиотека
          </a>
          {routeCharacterId &&
            character &&
            sections.map((item) => (
              <a
                key={item.id}
                href={sectionHref(item.id)}
                className={section === item.id ? 'nav-item active' : 'nav-item'}
                aria-current={section === item.id ? 'page' : undefined}
              >
                <span className="nav-icon">{item.icon}</span>
                {item.label}
                {section === item.id && <span className="nav-dot" />}
              </a>
            ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="online-dot" />
          {saveError ? 'ОШИБКА СОХРАНЕНИЯ' : 'ЛОКАЛЬНОЕ СОХРАНЕНИЕ'} <b>●</b>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div className="crumb">
            GLORIA <span>/</span> <b>{sectionLabel.toUpperCase()}</b>
          </div>
          <div className="top-status">
            <span className="online-dot" /> {saveError ? 'ОШИБКА СОХРАНЕНИЯ' : 'АВТОСОХРАНЕНИЕ'}
          </div>
        </header>
        <div className="content">
          <div className="eyebrow">
            {character
              ? `${character.profile.name || 'БЕЗ ИМЕНИ'} · ${speciesName.toLocaleUpperCase('ru')} · ДЕНЬ ${character.day}`
              : 'БИБЛИОТЕКА · ЛОКАЛЬНЫЕ ЛИСТЫ'}
          </div>
          <div className="heading-row">
            <div>
              <h1>{section === 'home' && character ? 'Панель персонажа' : sectionLabel}</h1>
              <p>
                {character
                  ? 'Управление листом персонажа'
                  : 'Интерактивный лист персонажа для научно-фантастической RPG'}
              </p>
            </div>
            {character && (
              <a className="quiet-button export-link" href={sectionHref('profile')}>
                Профиль <span>↗</span>
              </a>
            )}
          </div>
          {saveErrorMessage && (
            <div className="warning-note" role="alert">
              {saveErrorMessage}
            </div>
          )}
          {content}
          <footer>
            <span>
              GLORIA CHARACTER SHEET <b>·</b> MVP 0.1
            </span>
            <span>СОХРАНЕНИЕ НА ЭТОМ УСТРОЙСТВЕ</span>
          </footer>
        </div>
      </main>
      {character && routeCharacterId && (
        <nav className="mobile-nav" aria-label="Разделы листа">
          {sections.map((item) => (
            <a
              key={item.id}
              href={sectionHref(item.id)}
              className={section === item.id ? 'mobile-link active' : 'mobile-link'}
              aria-label={item.label}
            >
              <span>{item.icon}</span>
              <small>{item.label}</small>
            </a>
          ))}
        </nav>
      )}
    </div>
  );
}
