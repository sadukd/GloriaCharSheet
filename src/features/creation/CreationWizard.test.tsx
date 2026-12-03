/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Character } from '../../domain/types';
import { createCommands, type CharacterCreation, type NeedsReport } from '../../application/commands';
import { catalogSet, genes, implants, species } from '../../infrastructure/catalogs';
import { CreateScreen } from './CreationWizard';

const setup = (
  overrides: {
    createCharacter?: (input: CharacterCreation) => Character;
    getNeeds?: (character: Character) => NeedsReport;
    catalogs?: { genes: typeof genes; implants: typeof implants; species: typeof species };
  } = {},
) => {
  const onCreate = vi.fn(async () => true);
  const createCharacter = vi.fn(overrides.createCharacter ?? ((_input: CharacterCreation) => ({}) as Character));
  render(
    <CreateScreen
      onCreate={onCreate}
      createCharacter={createCharacter}
      getNeeds={overrides.getNeeds}
      catalogs={overrides.catalogs ?? { genes, implants, species }}
      onDirtyChange={vi.fn()}
    />,
  );
  return { onCreate, createCharacter };
};

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  const input = screen.getByRole('combobox', { name: label });
  await user.type(input, value);
  await user.click(screen.getByRole('option', { name: new RegExp(value, 'i') }));
}
async function chooseSpecies(user: ReturnType<typeof userEvent.setup>, name: string) {
  await choose(user, 'Вид персонажа', name);
  expect((screen.getByRole('combobox', { name: 'Вид персонажа' }) as HTMLInputElement).value).toContain(name);
}
async function profile(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /Продолжить/ }));
  await user.type(screen.getByLabelText('Имя персонажа'), name);
  const traitOptions = species.find(
    (entry) => entry.id === (name === 'Страж' ? 'guardian' : name === 'Алхимик' ? 'alchemist' : 'siphon'),
  )!.personalityTraits;
  await choose(user, 'Выбрать черту характера', traitOptions[0]);
  await choose(user, 'Выбрать черту характера', traitOptions[1]);
}

describe('CreationWizard', () => {
  it('requires an explicit species and exactly two distinct catalogue traits', async () => {
    const user = userEvent.setup();
    const { onCreate, createCharacter } = setup();
    expect((screen.getByRole('combobox', { name: 'Вид персонажа' }) as HTMLInputElement).value).toBe('');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    expect(screen.getByRole('alert').textContent).toContain('Выберите вид персонажа');
    await chooseSpecies(user, 'Сифон');
    await profile(user, 'Са');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    expect(screen.getByText('Врождённые модификации')).toBeTruthy();
    expect(onCreate).not.toHaveBeenCalled();
    expect(createCharacter).not.toHaveBeenCalled();
  });

  it('filters deprecated genes out of choices', async () => {
    const user = userEvent.setup();
    const deprecatedGenes = genes.map((gene) => (gene.id === 'magnetic-sense' ? { ...gene, deprecated: true } : gene));
    setup({ catalogs: { genes: deprecatedGenes, implants, species } });
    await chooseSpecies(user, 'Сифон');
    await profile(user, 'Кандидат');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    const choice = screen.getByRole('combobox', { name: 'Дополнительная генетическая модификация, выбор 1' });
    await user.type(choice, 'Магнитное чувство');
    expect(screen.getByText('Ничего не найдено')).toBeTruthy();
  });

  it('uses a checkbox for the optional neurocomputer and allows compensation', async () => {
    const user = userEvent.setup();
    const { onCreate, createCharacter } = setup();
    await chooseSpecies(user, 'Хранитель');
    await profile(user, 'Страж');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    const neuro = screen.getByRole('checkbox', { name: /Установить нейрокомпьютер/ });
    await user.click(neuro);
    expect((neuro as HTMLInputElement).checked).toBe(true);
    await user.click(neuro);
    expect((neuro as HTMLInputElement).checked).toBe(false);
    await choose(user, 'Киберимплант, выбор 1', '75 TR за отказ от выбора');
    expect(screen.queryByRole('combobox', { name: 'Киберимплант, выбор 2' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Создать персонажа/ }));
    expect(createCharacter).toHaveBeenCalledWith(
      expect.objectContaining({ selections: expect.objectContaining({ 'implant-choice': ['compensation'] }) }),
    );
    expect(onCreate).toHaveBeenCalledOnce();
  });

  it('previews the final character state rather than a log of creation operations', async () => {
    const user = userEvent.setup();
    const commands = createCommands(catalogSet);
    setup({ createCharacter: (input) => commands.createCharacter(input), getNeeds: commands.getNeeds });
    await chooseSpecies(user, 'Сифон');
    await profile(user, 'Аманар');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await choose(user, 'Дополнительная генетическая модификация, выбор 1', 'Компенсация 100 TR');
    await choose(user, 'Киберимплант, выбор 1', 'Компенсация 75 TR');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));

    expect(screen.getByRole('heading', { name: 'Гены' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Импланты' })).toBeTruthy();
    expect(screen.getByText(/Стартовые запасы:/)).toBeTruthy();
    expect(screen.getByText(/Потребность:/)).toBeTruthy();
    expect(screen.queryByText(/Добавить ген:|Удалить ген:/)).toBeNull();
    expect(screen.getByText('Спинные термопластины-конденсаторы')).toBeTruthy();
  });

  it('allows even gene removals and checkbox selection for replacements', async () => {
    const user = userEvent.setup();
    const { createCharacter } = setup();
    await chooseSpecies(user, 'Алхимик');
    await profile(user, 'Алхимик');
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await choose(user, 'Дополнительная генетическая модификация, выбор 1', 'Биолюминесценция');
    const removalChecks = screen.getAllByRole('checkbox').filter((box) => {
      const label = box.closest('label')?.textContent ?? '';
      return label.includes('Фильтрующие мембраны') || label.includes('Токсиноустойчивость');
    });
    await user.click(removalChecks[0]);
    await user.click(removalChecks[1]);
    await user.click(screen.getByRole('checkbox', { name: /Хроматофоры/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.click(screen.getByRole('button', { name: /Создать персонажа/ }));
    expect(createCharacter).toHaveBeenCalledWith(
      expect.objectContaining({
        geneExchange: {
          removeGeneIds: expect.arrayContaining(['filtering-membranes', 'toxin-resistance']),
          addGeneIds: ['chromatophores'],
        },
      }),
    );
  });
});
