/** @vitest-environment jsdom */
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { createCommands } from '../../application/commands';
import {
  abilities,
  catalogSet,
  geneCombinations,
  genes,
  implants,
  species,
  statRegistry,
} from '../../infrastructure/catalogs';
import { OrganismScreen } from './OrganismScreen';

const character = {
  ...createCommands(catalogSet).createSiphon({
    name: 'Проверка',
    age: null,
    personality: ['спокойный', 'наблюдательный'],
    geneticCompensation: true,
    extraGene: null,
    implantCompensation: false,
    selectedImplant: 'infrared-detector',
    neurocomputer: false,
  }),
  profile: {
    ...createCommands(catalogSet).createSiphon({
      name: 'Проверка',
      age: null,
      personality: ['спокойный', 'наблюдательный'],
      geneticCompensation: true,
      extraGene: null,
      implantCompensation: false,
      selectedImplant: 'infrared-detector',
      neurocomputer: false,
    }).profile,
    speciesId: 'ignis',
  },
};

function OrganismHarness() {
  const [current, setCurrent] = useState(character);
  return (
    <>
      <output aria-label="Количество генов">{current.geneIds.length}</output>
      <OrganismScreen
        character={current}
        updateCharacter={(change) => setCurrent((previous) => change(previous))}
        genes={genes}
        implants={implants}
        geneCombinations={geneCombinations}
        statRegistry={statRegistry}
        abilities={abilities}
        species={species}
        getNeeds={createCommands(catalogSet).getNeeds}
      />
    </>
  );
}

describe('OrganismScreen', () => {
  it('shows the ability definitions declared by the selected species', () => {
    render(
      <OrganismScreen
        character={character}
        updateCharacter={() => undefined}
        genes={genes}
        implants={implants}
        geneCombinations={geneCombinations}
        statRegistry={statRegistry}
        abilities={abilities}
        species={species}
        getNeeds={createCommands(catalogSet).getNeeds}
      />,
    );

    expect(screen.getByText('Особенности вида')).toBeTruthy();
    expect(screen.getByText(abilities.find((entry) => entry.id === 'ignis-intrusive-thoughts')!.name)).toBeTruthy();
  });

  it('hides already installed genes from the add catalog', async () => {
    const user = userEvent.setup();
    render(<OrganismHarness />);
    const installedGene = genes.find((entry) => entry.id === character.geneIds[0])!;

    await user.type(screen.getByRole('combobox', { name: 'Добавить ген' }), installedGene.name);
    expect(screen.getByText('Ничего не найдено')).toBeTruthy();
    expect(screen.getByLabelText('Количество генов').textContent).toBe('6');
  });

  it('allows disabling and re-enabling an implant and derives dependent activity', async () => {
    const user = userEvent.setup();
    render(<OrganismHarness />);
    const converter = screen.getByText('Конвертер АТФ').closest('article')!;

    await user.click(within(converter).getByRole('button', { name: 'Отключить' }));
    expect(within(converter).getByText(/Отключён вручную/)).toBeTruthy();
    expect(screen.getByText(/Зависимость: Конвертер АТФ/)).toBeTruthy();

    await user.click(within(converter).getByRole('button', { name: 'Включить' }));
    expect(within(converter).getByText(/Активен · 1 мг\/сут/)).toBeTruthy();
  });

  it('lets characters of any species create and edit descriptive symbiotes', async () => {
    const user = userEvent.setup();
    render(<OrganismHarness />);
    await user.click(screen.getByRole('button', { name: /Добавить симбиота/ }));
    await user.type(screen.getByLabelText('Название'), 'Кнут');
    await user.type(screen.getByLabelText('Способность / описание'), 'Хватательный отросток');
    await user.clear(screen.getByLabelText('Калории в сутки'));
    await user.type(screen.getByLabelText('Калории в сутки'), '500');
    await user.clear(screen.getByLabelText('Элементы, г/сутки'));
    await user.type(screen.getByLabelText('Элементы, г/сутки'), '50');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    const symbioteRow = screen.getByText('Кнут').closest('article')!;
    expect(within(symbioteRow).getByText('Хватательный отросток')).toBeTruthy();
    expect(within(symbioteRow).getByText('500 ккал/сут · 50 г элементов/сут')).toBeTruthy();
    await user.click(within(symbioteRow).getByRole('button', { name: 'Изменить' }));
    await user.clear(screen.getByLabelText('Название'));
    await user.type(screen.getByLabelText('Название'), 'Улучшенный кнут');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));
    expect(screen.getByText('Улучшенный кнут')).toBeTruthy();
  });
});
