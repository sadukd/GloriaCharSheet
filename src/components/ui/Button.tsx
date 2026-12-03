import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

const variants: Record<ButtonVariant, string> = {
  primary: 'primary-button',
  secondary: 'quiet-button',
  ghost: 'text-action',
  destructive: 'text-action danger',
};

export function Button({
  variant = 'primary',
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime-300 disabled:pointer-events-none disabled:opacity-50 ${variants[variant]} ${className}`.trim()}
      {...props}
    />
  );
}
