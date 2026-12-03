/** @vitest-environment jsdom */
import { useState } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Character } from '../../domain/types';
import { createCommands } from '../../application/commands';
import { catalogSet, species } from '../../infrastructure/catalogs';
import { DashboardScreen } from './DashboardScreen';
import { characterSections } from './sections';

const commands = createCommands(catalogSet);
const initialCharacter = commands.createSiphon({
  name: 'Проверка',
  age: null,
  personality: ['спокойный', 'наблюдательный'],
  geneticCompensation: true,
  extraGene: null,
  implantCompensation: false,
  selectedImplant: 'infrared-detector',
  neurocomputer: false,
});

function DashboardHarness({ initial = initialCharacter }: { initial?: Character }) {
  const [character, setCharacter] = useState<Character>(initial);
  return (
    <DashboardScreen
      character={character}
      onChange={(key, value) =>
        setCharacter((current) => ({ ...current, resources: { ...current.resources, [key]: value } }))
      }
      onEndDay={() => setCharacter((current) => commands.advanceDay(current))}
      updateCharacter={(change) => setCharacter((current) => change(current))}
      getNeeds={commands.getNeeds}
      previewAdvanceDay={commands.previewAdvanceDay}
      species={species}
      sections={characterSections}
      applyDamage={commands.applyDamage}
      setGameDay={commands.setGameDay}
      startSession={commands.startSession}
      endCombat={commands.endCombat}
    />
  );
}

describe('DashboardScreen', () => {
  it('updates environmental conditions and reflects their recalculated need', async () => {
    const user = userEvent.setup();
    render(<DashboardHarness />);

    expect(screen.getByText(/Расход: 1950 ккал\/сут/)).toBeTruthy();
    const sunlight = screen.getByRole('button', { name: /8 часов под прямым солнцем/ });
    await user.click(sunlight);
    expect(screen.getByText(/Расход: 1750 ккал\/сут/)).toBeTruthy();
    expect(sunlight.getAttribute('aria-pressed')).toBe('true');
  });

  it('keeps hibernation selectable without a gene and applies its effect when the gene exists', async () => {
    const user = userEvent.setup();
    const withoutGene = { ...initialCharacter, geneIds: [], implants: [] };
    render(<DashboardHarness initial={withoutGene} />);
    const hibernation = screen.getByRole('button', { name: 'Состояние гибернации' });
    const before = screen.getByText(/Расход: .*ккал\/сут/).textContent;
    await user.click(hibernation);
    expect(hibernation.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Расход: .*ккал\/сут/).textContent).toBe(before);

    cleanup();
    const withGene = { ...initialCharacter, geneIds: [...initialCharacter.geneIds, 'hibernation-metabolism'] };
    render(<DashboardHarness initial={withGene} />);
    const hibernationWithGene = screen.getByRole('button', { name: 'Состояние гибернации' });
    await user.click(hibernationWithGene);
    expect(hibernationWithGene.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Расход: 450 ккал\/сут/)).toBeTruthy();
  });

  it('shows and updates one aggregate durability pool for multiple armor pieces', async () => {
    const user = userEvent.setup();
    const character = {
      ...initialCharacter,
      armorPoolCurrent: 6,
      items: [
        {
          id: 'armor-a',
          name: 'A',
          description: '',
          type: 'armor' as const,
          armorLevel: 1,
          durability: 2,
          maxDurability: 2,
          size: null,
          location: 'equipped' as const,
        },
        {
          id: 'armor-b',
          name: 'B',
          description: '',
          type: 'armor' as const,
          armorLevel: 3,
          durability: 4,
          maxDurability: 4,
          size: null,
          location: 'equipped' as const,
        },
      ],
    };
    render(<DashboardHarness initial={character} />);

    await user.click(screen.getByRole('button', { name: 'Нанести урон' }));
    await user.type(screen.getByLabelText('Бронебойность успешной атаки (ББ)'), '4');
    await user.click(screen.getByRole('button', { name: 'Применить' }));
    expect(screen.getByText('5 / 6')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('restores full healing and armor repair actions', async () => {
    const user = userEvent.setup();
    const character = {
      ...initialCharacter,
      health: { currentHp: 0, maxHp: 4, critical: true, status: 'Критическое', notes: 'Старая травма' },
      naturalArmorMaxDurability: 2,
      armorPoolCurrent: 0,
    };
    render(<DashboardHarness initial={character} />);

    await user.click(screen.getByRole('button', { name: 'Полностью вылечить' }));
    expect(screen.getByText('4/4 HP · стабильно')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Починить броню полностью' }));
    expect(screen.getByText('2 / 2')).toBeTruthy();
  });

  it('lets the natural armor maximum replace zero and initializes shared durability once', async () => {
    const user = userEvent.setup();
    render(<DashboardHarness />);
    const maximum = screen.getByLabelText('Естественная броня: максимум');
    await user.click(maximum);
    await user.type(maximum, '5');
    expect((maximum as HTMLInputElement).value).toBe('5');
    expect(screen.getByText('5 / 5')).toBeTruthy();
  });

  it('allows day advance after an implant is disabled without charging its stabilit', () => {
    const character = {
      ...initialCharacter,
      implants: initialCharacter.implants.map((implant) => ({
        ...implant,
        disabled: implant.definitionId === 'atp-converter',
      })),
    };
    render(<DashboardHarness initial={character} />);

    expect(screen.queryByRole('alert')?.textContent ?? '').not.toContain('Q03');
    expect(screen.getByRole('button', { name: /Завершить день/ }).hasAttribute('disabled')).toBe(false);
  });

  it('does not warn when advancing the day will exhaust or overdraw reserves', () => {
    const character = { ...initialCharacter, resources: { calories: 100, elementsG: 100, stabilitMg: 0 } };
    render(<DashboardHarness initial={character} />);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Завершить день/ }).hasAttribute('disabled')).toBe(false);
  });
});
