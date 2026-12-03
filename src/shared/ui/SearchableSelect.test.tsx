/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchableSelect } from './SearchableSelect';

describe('SearchableSelect', () => {
  it('filters by name, category and description, then selects by keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <SearchableSelect
        label="Добавить ген"
        value=""
        onChange={onChange}
        items={[
          { id: 'one', label: 'Светопоглощающий пигмент', category: 'Покров', description: 'Поглощает свет' },
          { id: 'two', label: 'Термопластины', category: 'Защита', description: 'Солнечная энергия' },
        ]}
      />,
    );

    const input = screen.getByRole('combobox', { name: 'Добавить ген' });
    await user.click(input);
    await user.type(input, 'сОЛнЕЧНАЯ');
    expect(screen.getByText('Термопластины')).toBeTruthy();
    expect(screen.queryByText('Светопоглощающий пигмент')).toBeNull();
    await user.clear(input);
    await user.type(input, 'заЩиТа');
    expect(screen.getByText('Термопластины')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith('two');
  });

  it('shows installed selection details and does not allow disabled options', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <SearchableSelect
        label="Имплант"
        value="fixed"
        onChange={onChange}
        items={[
          { id: 'fixed', label: 'Конвертер АТФ', description: 'Встроен' },
          { id: 'locked', label: 'Сканер', disabled: true },
        ]}
      />,
    );

    expect(screen.getByText('Встроен')).toBeTruthy();
    const input = screen.getByRole('combobox', { name: 'Имплант' });
    await user.click(input);
    expect(within(screen.getByRole('listbox')).getByRole('option', { name: 'Сканер' }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(onChange).not.toHaveBeenCalled();
  });
});
