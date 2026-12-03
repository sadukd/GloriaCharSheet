/** @vitest-environment jsdom */
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { createCommands } from './application/commands';
import { catalogSet } from './infrastructure/catalogs';

const makeCharacter = (name: string) =>
  createCommands(catalogSet).createSiphon({
    name,
    age: null,
    personality: ['спокойный', 'наблюдательный'],
    extraGene: null,
    geneticCompensation: true,
    selectedImplant: null,
    implantCompensation: true,
    neurocomputer: false,
  });
const readStoredCharacter = (id: string) =>
  JSON.parse(localStorage.getItem(`gloria-character-${id}`) ?? 'null') as { profile: { name: string } } | null;

function renderLibrary() {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/library'] });
  return { router, ...render(<RouterProvider router={router} />) };
}

describe('App library import flow', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('imports a new character and replaces a matching ID only after confirmation', async () => {
    const user = userEvent.setup();
    renderLibrary();
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    const first = makeCharacter('Первый лист');
    const input = screen.getByLabelText('Импорт JSON');

    await user.upload(input, new File([JSON.stringify(first)], 'first.json', { type: 'application/json' }));
    await waitFor(() => expect(readStoredCharacter(first.id)?.profile.name).toBe('Первый лист'));

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const replacement = { ...first, profile: { ...first.profile, name: 'Заменённый лист' } };
    await user.upload(
      screen.getByLabelText('Импорт JSON'),
      new File([JSON.stringify(replacement)], 'replacement.json', { type: 'application/json' }),
    );

    await waitFor(() => expect(readStoredCharacter(first.id)?.profile.name).toBe('Заменённый лист'));
    expect(window.confirm).toHaveBeenCalledWith('Заменить лист «Заменённый лист» с таким же ID?');
  });

  it('updates the active character when its library record is replaced by import', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { router } = renderLibrary();
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    const original = makeCharacter('Исходный лист');
    const input = screen.getByLabelText('Импорт JSON');
    await user.upload(input, new File([JSON.stringify(original)], 'original.json', { type: 'application/json' }));
    await waitFor(() => expect(readStoredCharacter(original.id)?.profile.name).toBe('Исходный лист'));

    await user.click(screen.getByRole('button', { name: 'Открыть' }));
    await screen.findByRole('heading', { name: 'Панель персонажа' });
    await router.navigate('/library');
    await screen.findByRole('heading', { name: 'Листы персонажей' });

    const replacement = { ...original, profile: { ...original.profile, name: 'Импортированная замена' } };
    await user.upload(
      screen.getByLabelText('Импорт JSON'),
      new File([JSON.stringify(replacement)], 'replacement.json', { type: 'application/json' }),
    );
    await waitFor(() => expect(readStoredCharacter(original.id)?.profile.name).toBe('Импортированная замена'));

    await router.navigate(`/character/${original.id}/profile`);
    await waitFor(() =>
      expect((screen.getByLabelText('Имя') as HTMLInputElement).value).toBe('Импортированная замена'),
    );
    expect(confirm).toHaveBeenCalled();
  });

  it('rejects unknown species references without replacing stored data', async () => {
    const user = userEvent.setup();
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    renderLibrary();
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    const existing = makeCharacter('Сохранённый лист');
    const input = screen.getByLabelText('Импорт JSON');
    await user.upload(input, new File([JSON.stringify(existing)], 'existing.json', { type: 'application/json' }));
    await waitFor(() => expect(readStoredCharacter(existing.id)?.profile.name).toBe('Сохранённый лист'));

    const invalid = { ...existing, profile: { ...existing.profile, speciesId: 'missing-species' } };
    await user.upload(input, new File([JSON.stringify(invalid)], 'invalid.json', { type: 'application/json' }));

    await waitFor(() => expect(alert).toHaveBeenCalledWith(expect.stringContaining('missing-species')));
    expect(readStoredCharacter(existing.id)?.profile.name).toBe('Сохранённый лист');
  });

  it('leaves stored data unchanged when replacement is cancelled and deletes only after confirmation', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderLibrary();
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    const existing = makeCharacter('Исходное имя');
    const input = screen.getByLabelText('Импорт JSON');
    await user.upload(input, new File([JSON.stringify(existing)], 'existing.json', { type: 'application/json' }));
    await waitFor(() => expect(readStoredCharacter(existing.id)?.profile.name).toBe('Исходное имя'));

    const replacement = { ...existing, profile: { ...existing.profile, name: 'Имя из замены' } };
    await user.upload(input, new File([JSON.stringify(replacement)], 'replacement.json', { type: 'application/json' }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(readStoredCharacter(existing.id)?.profile.name).toBe('Исходное имя');

    confirm.mockReturnValue(true);
    await user.click(screen.getByRole('button', { name: 'Удалить' }));
    expect(confirm).toHaveBeenCalledWith('Удалить лист персонажа из этого браузера? Это действие нельзя отменить.');
    await waitFor(() => expect(readStoredCharacter(existing.id)).toBeNull());
  });

  it('reports a storage quota failure and leaves the library empty', async () => {
    const user = userEvent.setup();
    const alert = vi.spyOn(window, 'alert').mockImplementation(() => undefined);
    const originalSetItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key.startsWith('gloria-character-')) throw new DOMException('Storage full', 'QuotaExceededError');
      originalSetItem.call(this, key, value);
    });
    renderLibrary();
    await screen.findByRole('heading', { name: 'Листы персонажей' });
    const character = makeCharacter('Не сохранится');

    await user.upload(
      screen.getByLabelText('Импорт JSON'),
      new File([JSON.stringify(character)], 'quota.json', { type: 'application/json' }),
    );

    await waitFor(() => expect(alert).toHaveBeenCalledWith('Не удалось импортировать JSON. Библиотека не изменена.'));
    expect(readStoredCharacter(character.id)).toBeNull();
    expect(screen.getByText('Листов пока нет. Создайте персонажа или импортируйте JSON.')).toBeTruthy();
  });
});
