/** @vitest-environment jsdom */
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Character } from '../../domain/types';
import { createCommands } from '../../application/commands';
import { catalogSet } from '../../infrastructure/catalogs';
import { ProfileScreen } from './ProfileScreen';

const characterFactory = createCommands(catalogSet).createSiphon;
const initialCharacter = characterFactory({
  name: 'Проверка',
  age: null,
  personality: ['спокойный', 'наблюдательный'],
  geneticCompensation: true,
  extraGene: null,
  implantCompensation: true,
  selectedImplant: null,
  neurocomputer: false,
});
const species = catalogSet.species;

function ProfileHarness({ onExport = vi.fn() }: { onExport?: (character: Character) => void } = {}) {
  const [character, setCharacter] = useState<Character>(initialCharacter);
  return (
    <>
      <output aria-label="Состояние персонажа">{JSON.stringify(character)}</output>
      <ProfileScreen
        character={character}
        updateCharacter={(change) => setCharacter((current) => change(current))}
        species={species}
        prepareImport={async () => ({ success: false, error: 'Ошибка теста' })}
        onExport={onExport}
      />
    </>
  );
}

describe('ProfileScreen', () => {
  it('exports the currently displayed character', async () => {
    const user = userEvent.setup();
    const onExport = vi.fn();
    render(<ProfileHarness onExport={onExport} />);

    await user.click(screen.getByRole('button', { name: /Экспорт JSON/ }));

    expect(onExport).toHaveBeenCalledWith(initialCharacter);
  });

  it('replaces innate species mechanics while preserving resources', async () => {
    const user = userEvent.setup();
    render(<ProfileHarness />);

    const speciesSelect = screen.getByLabelText(/^Вид/);
    await user.selectOptions(speciesSelect, 'cosmopolitan');

    expect((speciesSelect as HTMLSelectElement).value).toBe('cosmopolitan');
    expect(screen.getByText(/При смене вида врождённые гены/)).toBeTruthy();
    const updated = JSON.parse(screen.getByLabelText('Состояние персонажа').textContent ?? 'null') as Character;
    expect(updated.geneIds).toEqual(catalogSet.species.find((entry) => entry.id === 'cosmopolitan')!.innateGeneIds);
    expect(updated.geneIds).not.toEqual(initialCharacter.geneIds);
    expect(updated.resources).toEqual(initialCharacter.resources);
  });
});
