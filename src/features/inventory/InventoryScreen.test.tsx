/** @vitest-environment jsdom */
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { Character } from '../../domain/types';
import { createCommands } from '../../application/commands';
import { catalogSet, statRegistry } from '../../infrastructure/catalogs';
import { InventoryScreen } from './InventoryScreen';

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

function InventoryHarness() {
  const [character, setCharacter] = useState<Character>(initialCharacter);
  return (
    <InventoryScreen
      character={character}
      updateCharacter={(change) => setCharacter((current) => commands.validateCharacterState(change(current)))}
      statRegistry={statRegistry}
      getNeeds={commands.getNeeds}
      setItemEquipped={commands.setItemEquipped}
      consumeItem={commands.consumeItem}
      removeItem={commands.removeItem}
    />
  );
}

describe('InventoryScreen', () => {
  it('creates a slotless misc item and displays it in its own group', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Прочее' }));
    await user.type(screen.getByLabelText('Название'), 'Полевой журнал');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByRole('heading', { name: 'Без слота' })).toBeTruthy();
    expect(screen.getByText('Полевой журнал')).toBeTruthy();
  });

  it('edits descriptive item traits and keeps a misc stack at zero', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Прочее' }));
    await user.type(screen.getByLabelText('Название'), 'Полевой журнал');
    await user.type(screen.getByLabelText('Описание'), 'Кожаная обложка');
    await user.click(screen.getByRole('button', { name: 'Добавить трейт' }));
    await user.type(screen.getByLabelText('Название трейта'), 'Водостойкий');
    await user.type(screen.getByLabelText('Описание трейта'), 'Не боится дождя');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByText('Водостойкий')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Уменьшить количество Полевой журнал' }));
    expect(screen.getByText('Прочее · S · количество: 0 · Кожаная обложка')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Увеличить количество Полевой журнал' }));
    expect(screen.getByText('Прочее · S · количество: 1 · Кожаная обложка')).toBeTruthy();
  });

  it('resets the new draft when its type is changed', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Оружие' }));
    await user.type(screen.getByLabelText('Название'), 'Пробный карабин');
    await user.click(screen.getByRole('button', { name: 'Сменить тип' }));
    await user.click(screen.getByRole('button', { name: 'Прочее' }));

    expect((screen.getByLabelText('Название') as HTMLInputElement).value).toBe('');
    expect(screen.queryByLabelText('Бронебойность')).toBeNull();
  });

  it('keeps size and placement consistent when moving a slotted item to slotless storage', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Прочее' }));
    await user.type(screen.getByLabelText('Название'), 'Полевой журнал');
    await user.selectOptions(screen.getByLabelText('Размещение'), 'slotless');

    expect((screen.getByLabelText('Размер предмета') as HTMLSelectElement).value).toBe('');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByRole('heading', { name: 'Без слота' })).toBeTruthy();
    expect(screen.getByText('Полевой журнал')).toBeTruthy();
  });

  it('moves a slotless item into stored placement when a size is selected', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Прочее' }));
    await user.type(screen.getByLabelText('Название'), 'Полевой журнал');
    await user.selectOptions(screen.getByLabelText('Размер предмета'), '');
    await user.selectOptions(screen.getByLabelText('Размер предмета'), 'M');

    expect((screen.getByLabelText('Размещение') as HTMLSelectElement).value).toBe('stored');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByRole('heading', { name: 'В инвентаре' })).toBeTruthy();
    expect(screen.getByText('Прочее · M · количество: 1')).toBeTruthy();
  });

  it.each([
    ['Броня', 'Нагрудник'],
    ['Экипировка', 'Разгрузка'],
  ])('allows %s to be equipped without assigning a slot size', async (typeLabel, itemName) => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: typeLabel }));
    await user.type(screen.getByLabelText('Название'), itemName);
    await user.selectOptions(screen.getByLabelText('Размещение'), 'equipped');

    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByRole('heading', { name: 'Надето' })).toBeTruthy();
    expect(screen.getByText(itemName)).toBeTruthy();
  });

  it('rejects malformed weapon ranges instead of silently dropping segments', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Оружие' }));
    await user.type(screen.getByLabelText('Название'), 'Пробный карабин');
    await user.click(screen.getByRole('button', { name: 'Добавить учёт боеприпасов' }));
    await user.type(screen.getByLabelText('Тип патронов'), '9 мм');
    const maxAmmo = screen.getByLabelText('Максимум боеприпасов');
    await user.clear(maxAmmo);
    await user.type(maxAmmo, '10');
    await user.type(screen.getByLabelText('Дистанции через дефис (например, 10-12-14 или 4-10)'), '10-abc-20');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByRole('alert').textContent).toContain('Укажите дистанции числами');
    expect(screen.queryByText('Пробный карабин')).toBeNull();
  });

  it('preserves both two and three entered weapon distances', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Оружие' }));
    await user.type(screen.getByLabelText('Название'), 'Пробный карабин');
    await user.click(screen.getByRole('button', { name: 'Добавить учёт боеприпасов' }));
    await user.type(screen.getByLabelText('Тип патронов'), '9 мм');
    const maxAmmo = screen.getByLabelText('Максимум боеприпасов');
    await user.clear(maxAmmo);
    await user.type(maxAmmo, '10');
    await user.type(screen.getByLabelText('Дистанции через дефис (например, 10-12-14 или 4-10)'), '4-10-18');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByText('ББ 0 · дистанции: 4 / 10 / 18 · боеприпасы 10/10 · 9 мм')).toBeTruthy();
    await user.click(screen.getAllByRole('button', { name: 'Изменить' })[0]);
    expect(
      (screen.getByLabelText('Дистанции через дефис (например, 10-12-14 или 4-10)') as HTMLInputElement).value,
    ).toBe('4-10-18');
  });

  it('creates a slotless ammunition stack from a newly created weapon and hides placement controls', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Оружие' }));
    await user.type(screen.getByLabelText('Название'), 'Пистолет');
    expect(screen.queryByLabelText('Размещение')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Добавить учёт боеприпасов' }));
    await user.type(screen.getByLabelText('Тип патронов'), '9 мм');
    const maximum = screen.getByLabelText('Максимум боеприпасов');
    await user.clear(maximum);
    await user.type(maximum, '10');
    await user.click(screen.getByRole('button', { name: 'Сохранить' }));

    expect(screen.getByText('ББ 0 · боеприпасы 10/10 · 9 мм')).toBeTruthy();
    expect(screen.getByText('Патроны')).toBeTruthy();
    expect(screen.getByText('Расходник · без слота · количество: 10 · Тип: 9 мм')).toBeTruthy();
  });

  it('replaces an initial zero when entering weapon armor penetration', async () => {
    const user = userEvent.setup();
    render(<InventoryHarness />);

    await user.click(screen.getByRole('button', { name: /Добавить предмет/ }));
    await user.click(screen.getByRole('button', { name: 'Оружие' }));
    expect(screen.queryByLabelText('Дистанции через дефис (например, 10-12-14 или 4-10)')).toBeNull();
    const penetration = screen.getByLabelText('Бронебойность');
    await user.click(penetration);
    await user.type(penetration, '111');
    expect((penetration as HTMLInputElement).value).toBe('111');
  });
});
