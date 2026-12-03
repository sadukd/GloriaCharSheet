/** @vitest-environment jsdom */
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createCommands } from './application/commands';
import { catalogSet } from './infrastructure/catalogs';

const character = createCommands(catalogSet).createSiphon({
  name: 'Проверка сохранения',
  age: null,
  personality: ['спокойный', 'наблюдательный'],
  extraGene: null,
  geneticCompensation: true,
  selectedImplant: null,
  implantCompensation: true,
  neurocomputer: false,
});

describe('App persistence boundary', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('does not publish an edit when the character record write fails', async () => {
    const user = userEvent.setup();
    const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/library'] });
    render(<RouterProvider router={router} />);
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    await user.upload(
      screen.getByLabelText('Импорт JSON'),
      new File([JSON.stringify(character)], 'character.json', { type: 'application/json' }),
    );
    await waitFor(() => expect(localStorage.getItem(`gloria-character-${character.id}`)).not.toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Открыть' }));
    await screen.findByRole('heading', { name: 'Панель персонажа' });

    const originalSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === `gloria-character-${character.id}`) {
        throw new DOMException('Storage full', 'QuotaExceededError');
      }
      originalSetItem.call(this, key, value);
    });
    const calories = screen.getByRole('textbox', { name: 'Калории: текущий запас' }) as HTMLInputElement;
    const initialValue = calories.value;

    await user.clear(calories);
    await user.type(calories, '9999');

    await waitFor(() => expect(screen.getAllByText('ОШИБКА СОХРАНЕНИЯ').length).toBeGreaterThan(0));
    expect(calories.value).toBe('9999');
    expect(initialValue).toBe('3900');
    expect(JSON.parse(localStorage.getItem(`gloria-character-${character.id}`) ?? 'null').resources.calories).toBe(
      character.resources.calories,
    );
  });
});
