import { useEffect, useMemo, useState } from 'react';
import { useBlocker, useLocation, useNavigate } from 'react-router-dom';
import { createCommands } from './application/commands';
import {
  abilities,
  catalogSet,
  genes,
  geneCombinations,
  implants,
  species,
  statRegistry,
} from './infrastructure/catalogs';
import { useCharacterPersistence } from './app/useCharacterPersistence';
import { AppShell } from './app/AppShell';
import { CreateScreen } from './features/creation/CreationWizard';
import { LibraryScreen } from './features/library/LibraryScreen';
import { AbilitiesScreen } from './features/abilities/AbilitiesScreen';
import { OrganismScreen } from './features/organism/OrganismScreen';
import { ProfileScreen } from './features/profile/ProfileScreen';
import { DashboardScreen } from './features/dashboard/DashboardScreen';
import { characterSections as sections } from './features/dashboard/sections';
import { InventoryScreen } from './features/inventory/InventoryScreen';

const commands = createCommands(catalogSet);
const {
  createCharacter,
  getNeeds,
  advanceDay,
  applyDamage,
  setGameDay,
  setItemEquipped,
  useSkill,
  endCombat,
  startSession,
  consumeItem,
  removeItem,
  setResource,
} = commands;
export default function App() {
  const route = useLocation();
  const navigate = useNavigate();
  const segments = route.pathname.split('/').filter(Boolean);
  const routeCharacterId = segments[0] === 'character' ? segments[1] : null;
  const section = routeCharacterId ? (segments[2] ?? 'home') : (segments[0] ?? 'library');
  const persistence = useCharacterPersistence(routeCharacterId, navigate);
  const {
    character,
    entries,
    saveError,
    saveErrorMessage,
    commitCharacter,
    create,
    saveImportedCharacter,
    findCharacter,
    remove,
    prepareImport,
  } = persistence;
  const [creationDirty, setCreationDirty] = useState(false);
  const blocker = useBlocker(creationDirty);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('Черновик персонажа не сохранён. Уйти и удалить его?')) blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  const sectionLabel =
    section === 'library'
      ? 'Библиотека'
      : section === 'create'
        ? 'Создание'
        : (sections.find((item) => item.id === section)?.label ?? 'Лист персонажа');
  const open = (id: string) => navigate(`/character/${id}/home`);
  const content = useMemo(() => {
    if (section === 'library')
      return (
        <LibraryScreen
          entries={entries}
          onOpen={open}
          onDelete={remove}
          onCreate={() => navigate('/create')}
          species={species}
          prepareImport={prepareImport}
          findCharacter={findCharacter}
          saveImportedCharacter={saveImportedCharacter}
        />
      );
    if (section === 'create')
      return (
        <CreateScreen
          onCreate={create}
          createCharacter={createCharacter}
          getNeeds={getNeeds}
          catalogs={{ genes, implants, species }}
          onDirtyChange={setCreationDirty}
        />
      );
    if (routeCharacterId && character?.id !== routeCharacterId)
      return (
        <section className="panel">
          <p className="muted">Открываю лист персонажа…</p>
        </section>
      );
    if (!character)
      return (
        <LibraryScreen
          entries={entries}
          onOpen={open}
          onDelete={remove}
          onCreate={() => navigate('/create')}
          species={species}
          prepareImport={prepareImport}
          findCharacter={findCharacter}
          saveImportedCharacter={saveImportedCharacter}
        />
      );
    if (section === 'home')
      return (
        <DashboardScreen
          character={character}
          onChange={(key, value) => void commitCharacter((current) => setResource(current, key, value))}
          onEndDay={() => void commitCharacter((current) => advanceDay(current))}
          updateCharacter={(fn) => void commitCharacter(fn)}
          getNeeds={getNeeds}
          previewAdvanceDay={commands.previewAdvanceDay}
          species={species}
          sections={sections}
          applyDamage={applyDamage}
          setGameDay={setGameDay}
          startSession={startSession}
          endCombat={endCombat}
        />
      );
    if (section === 'body')
      return (
        <OrganismScreen
          character={character}
          updateCharacter={(fn) => void commitCharacter(fn)}
          genes={genes}
          implants={implants}
          geneCombinations={geneCombinations}
          statRegistry={statRegistry}
          abilities={abilities}
          species={species}
          getNeeds={getNeeds}
        />
      );
    if (section === 'inventory')
      return (
        <InventoryScreen
          character={character}
          updateCharacter={(fn) => void commitCharacter(fn)}
          statRegistry={statRegistry}
          getNeeds={getNeeds}
          setItemEquipped={setItemEquipped}
          consumeItem={consumeItem}
          removeItem={removeItem}
        />
      );
    if (section === 'abilities')
      return (
        <AbilitiesScreen
          character={character}
          updateCharacter={(fn) => void commitCharacter(fn)}
          abilities={abilities}
          useSkill={useSkill}
          endCombat={endCombat}
          startSession={startSession}
        />
      );
    if (section === 'profile')
      return (
        <ProfileScreen
          character={character}
          updateCharacter={(fn) => void commitCharacter(fn)}
          species={species}
          prepareImport={prepareImport}
          onExport={persistence.exportCharacter}
        />
      );
    return (
      <section className="panel">
        <div className="eyebrow">ЛИСТ ПЕРСОНАЖА</div>
        <h2>{sectionLabel}</h2>
        <p className="muted">
          {section === 'body'
            ? 'Гены и импланты персонажа.'
            : section === 'inventory'
              ? 'Предметы и экипировка.'
              : section === 'abilities'
                ? 'Аспекты, навыки и вдохновение.'
                : 'Данные персонажа.'}
        </p>
        <div className="empty-state">Раздел будет доступен на соответствующем этапе реализации.</div>
      </section>
    );
  }, [character, entries, section, sectionLabel, routeCharacterId, commitCharacter, navigate]);

  return (
    <AppShell
      character={character}
      routeCharacterId={routeCharacterId}
      section={section}
      sectionLabel={sectionLabel}
      species={species}
      sections={sections}
      saveError={saveError}
      saveErrorMessage={saveErrorMessage}
      content={content}
    />
  );
}
