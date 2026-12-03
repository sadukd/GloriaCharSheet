import { useEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value'> & { value: number | string };

/** Keeps an editable text buffer so zero and partially typed decimals can be replaced naturally. */
export function NumericInput({ type: _type, value, onChange, onFocus, onBlur, ...props }: Props) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const pendingValue = useRef<number | string>(value);
  const isAllowed = (number: number) => {
    const min = props.min === undefined ? undefined : Number(props.min);
    const max = props.max === undefined ? undefined : Number(props.max);
    const step = props.step === undefined || props.step === 'any' ? undefined : Number(props.step);
    return (
      (min === undefined || number >= min) &&
      (max === undefined || number <= max) &&
      (step === undefined ||
        !Number.isFinite(step) ||
        step <= 0 ||
        Math.abs(number / step - Math.round(number / step)) < 1e-9)
    );
  };

  useEffect(() => {
    if (!focused || value !== pendingValue.current) setText(String(value));
    pendingValue.current = value;
  }, [value, focused]);

  return (
    <input
      {...props}
      type="text"
      inputMode={props.step === 'any' || Number(props.step) < 1 ? 'decimal' : 'numeric'}
      value={text}
      onFocus={(event) => {
        setFocused(true);
        if (value === 0) setText('');
        onFocus?.(event);
      }}
      onChange={(event) => {
        const next = event.currentTarget.value;
        const normalized = next.replace(',', '.');
        setText(normalized);
        if (!normalized.trim()) {
          if (typeof value === 'string') {
            onChange?.(event as ChangeEvent<HTMLInputElement>);
            pendingValue.current = '';
          }
          return;
        }
        if (
          /^-?(?:\d+\.?\d*|\.\d+)$/.test(normalized) &&
          Number.isFinite(Number(normalized)) &&
          isAllowed(Number(normalized))
        ) {
          event.currentTarget.value = normalized;
          onChange?.(event as ChangeEvent<HTMLInputElement>);
          pendingValue.current = Number(normalized);
        }
      }}
      onBlur={(event) => {
        setFocused(false);
        const parsed = Number(text.replace(',', '.'));
        if (text.trim() && Number.isFinite(parsed)) {
          const min = props.min === undefined ? -Infinity : Number(props.min);
          const max = props.max === undefined ? Infinity : Number(props.max);
          const normalized = Math.min(max, Math.max(min, parsed));
          setText(String(normalized));
          pendingValue.current = normalized;
          if (normalized !== parsed && onChange) {
            event.currentTarget.value = String(normalized);
            onChange(event as ChangeEvent<HTMLInputElement>);
          }
        } else {
          setText(String(value));
          pendingValue.current = value;
        }
        onBlur?.(event);
      }}
    />
  );
}
