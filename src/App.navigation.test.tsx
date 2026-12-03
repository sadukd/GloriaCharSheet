/** @vitest-environment jsdom */
import { useLocation, useNavigate, createMemoryRouter, RouterProvider } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

function NavigationControls() {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <>
      <button onClick={() => navigate('/library')}>Перейти в библиотеку</button>
      <output aria-label="Текущий маршрут">{location.pathname}</output>
    </>
  );
}

describe('App navigation guard', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('keeps an unsaved creation draft when the user cancels leaving', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <>
              <App />
              <NavigationControls />
            </>
          ),
        },
      ],
      { initialEntries: ['/create'] },
    );
    render(<RouterProvider router={router} />);

    await user.type(screen.getByRole('combobox', { name: 'Вид персонажа' }), 'Сифон');
    await user.click(screen.getByRole('option', { name: /Сифон/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.type(screen.getByLabelText('Имя персонажа'), 'Мира');
    await user.click(screen.getByRole('button', { name: 'Перейти в библиотеку' }));

    expect(window.confirm).toHaveBeenCalledWith('Черновик персонажа не сохранён. Уйти и удалить его?');
    expect(screen.getByLabelText('Текущий маршрут').textContent).toBe('/create');
    expect((screen.getByLabelText('Имя персонажа') as HTMLInputElement).value).toBe('Мира');
  });

  it('leaves the wizard after the user confirms discarding its draft', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const router = createMemoryRouter(
      [
        {
          path: '*',
          element: (
            <>
              <App />
              <NavigationControls />
            </>
          ),
        },
      ],
      { initialEntries: ['/create'] },
    );
    render(<RouterProvider router={router} />);

    await user.type(screen.getByRole('combobox', { name: 'Вид персонажа' }), 'Сифон');
    await user.click(screen.getByRole('option', { name: /Сифон/ }));
    await user.click(screen.getByRole('button', { name: /Продолжить/ }));
    await user.type(screen.getByLabelText('Имя персонажа'), 'Мира');
    await user.click(screen.getByRole('button', { name: 'Перейти в библиотеку' }));

    expect(screen.getByLabelText('Текущий маршрут').textContent).toBe('/library');
    expect(screen.getByRole('heading', { name: 'Листы персонажей' })).toBeTruthy();
  });
});
