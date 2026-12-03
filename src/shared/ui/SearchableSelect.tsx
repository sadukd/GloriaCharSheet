import { useEffect, useMemo, useState } from 'react';

export interface SearchOption {
  id: string;
  label: string;
  description?: string;
  category?: string;
  keywords?: string[];
  disabled?: boolean;
}
export function SearchableSelect({
  items,
  value,
  onChange,
  label,
  placeholder = 'Поиск по названию, категории или описанию',
  disabled = false,
}: {
  items: SearchOption[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ru');
    return items.filter(
      (item) =>
        !needle ||
        [item.label, item.description ?? '', item.category ?? '', ...(item.keywords ?? [])]
          .join(' ')
          .toLocaleLowerCase('ru')
          .includes(needle),
    );
  }, [items, query]);
  const selected = items.find((item) => item.id === value);
  useEffect(() => {
    if (!open) setQuery(selected?.label ?? '');
  }, [selected?.id, selected?.label, open]);
  const choose = (item: SearchOption) => {
    if (item.disabled) return;
    onChange(item.id);
    setQuery(item.label);
    setOpen(false);
  };
  return (
    <div
      className="searchable-select"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false);
          setQuery(selected?.label ?? '');
        }
      }}
    >
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls={`${label}-options`}
        aria-autocomplete="list"
        aria-label={label}
        type="search"
        placeholder={placeholder}
        value={query}
        disabled={disabled}
        onFocus={() => {
          setQuery('');
          setOpen(true);
        }}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            setOpen(true);
            setActive((index) => Math.min(index + 1, filtered.length - 1));
          } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActive((index) => Math.max(0, index - 1));
          } else if (event.key === 'Enter' && open && filtered[active]) {
            event.preventDefault();
            choose(filtered[active]);
          } else if (event.key === 'Escape') {
            setOpen(false);
            setQuery(selected?.label ?? '');
          }
        }}
      />
      {open && !disabled && (
        <ul id={`${label}-options`} role="listbox">
          {filtered.length ? (
            filtered.map((item, index) => (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={index === active}
                  disabled={item.disabled}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(item)}
                >
                  <b>{item.label}</b>
                  {item.category && <small>{item.category}</small>}
                  {item.description && <span>{item.description}</span>}
                </button>
              </li>
            ))
          ) : (
            <li className="combobox-empty">Ничего не найдено</li>
          )}
        </ul>
      )}
      {selected && !open && (
        <div className="search-selection">
          <b>{selected.label}</b>
          {selected.description && <p>{selected.description}</p>}
        </div>
      )}
    </div>
  );
}
