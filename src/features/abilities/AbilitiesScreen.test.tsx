/** @vitest-environment jsdom */
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Character } from '../../domain/types';
import { createCommands } from '../../application/commands';
import { abilities, catalogSet } from '../../infrastructure/catalogs';
import { AbilitiesScreen } from './AbilitiesScreen';

const commands = createCommands(catalogSet);
const initialCharacter = commands.createSiphon({
  name: 'Проверка',
  age: null,
  personality: ['спокойный', 'наблюдательный'],
  geneticCompensation: true,
  extraGene: null,
  implantCompensation: true,
  selectedImplant: null,
  neurocomputer: false,
});

function AbilitiesHarness() {
  const [character, setCharacter] = useState<Character>(initialCharacter);
  return (
    <AbilitiesScreen
      character={character}
      updateCharacter={(change) => setCharacter((current) => change(current))}
      abilities={abilities}
      useSkill={commands.useSkill}
      endCombat={commands.endCombat}
      startSession={commands.startSession}
    />
  );
}

describe('AbilitiesScreen', () => {
  it('tracks skill uses and restores them on the combat event', async () => {
    const user = userEvent.setup();
    render(<AbilitiesHarness />);

    await user.selectOptions(screen.getByLabelText('Раздел'), 'skill');
    await user.type(screen.getByLabelText('Название'), 'Полевой манёвр');
    await user.clear(screen.getByLabelText('Лимит применений'));
    await user.type(screen.getByLabelText('Лимит применений'), '2');
    await user.click(screen.getByRole('button', { name: /Добавить/ }));

    const useButtons = screen.getAllByRole('button', { name: 'Использовать' });
    await user.click(useButtons[0]);
    await user.click(useButtons[0]);
    expect(screen.getByText(/0 \/ 2 применений/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Использовать' }).hasAttribute('disabled')).toBe(true);

    await user.click(screen.getByRole('button', { name: /Бой завершён/ }));
    expect(screen.getByText(/2 \/ 2 применений/)).toBeTruthy();
  });

  it('restores aspect inspiration at the start of a session', async () => {
    const user = userEvent.setup();
    render(<AbilitiesHarness />);
    await user.click(screen.getByRole('button', { name: 'Увеличить Аспектное' }));
    expect(screen.getByText('1')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Начало партии/ }));
    expect(screen.getByText('2')).toBeTruthy();
  });
});
