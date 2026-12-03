/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { NumericInput } from './NumericInput';

function Harness({ initial = 0 }: { initial?: number }) {
  const [value, setValue] = useState(initial);
  return (
    <NumericInput
      aria-label="Число"
      min="0"
      step="any"
      value={value}
      onChange={(event) => {
        if (event.currentTarget.value !== '' && Number.isFinite(Number(event.currentTarget.value)))
          setValue(Number(event.currentTarget.value));
      }}
    />
  );
}

describe('NumericInput', () => {
  it('replaces initial zero and does not add a leading zero', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Число');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '4' } });
    expect((input as HTMLInputElement).value).toBe('4');
  });

  it('preserves nonzero values on focus and allows clearing while editing', () => {
    render(<Harness initial={12} />);
    const input = screen.getByLabelText('Число');
    fireEvent.focus(input);
    expect((input as HTMLInputElement).value).toBe('12');
    fireEvent.change(input, { target: { value: '' } });
    expect((input as HTMLInputElement).value).toBe('');
    fireEvent.change(input, { target: { value: '18' } });
    expect((input as HTMLInputElement).value).toBe('18');
  });

  it('accepts a decimal comma from mobile keyboards', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Число');
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '1,5' } });
    expect((input as HTMLInputElement).value).toBe('1.5');
  });
});
