'use client';

import type { ButtonHTMLAttributes } from 'react';
import { useFormStatus } from 'react-dom';

// Submit button with feedback: while its form is being sent, the clicked button shows a spinner
// and the form's buttons are disabled, so a second click cannot send the same thing twice.

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>;

export default function SubmitButton({ children, className = '', disabled, ...rest }: Props) {
  const { pending, data, action } = useFormStatus();
  // A form can have several buttons: tell them apart by their own action or by name and value.
  const mine =
    pending &&
    (typeof rest.formAction === 'function'
      ? action === rest.formAction
      : rest.name
        ? data?.get(rest.name) === String(rest.value ?? '')
        : true);
  return (
    <button
      type="submit"
      {...rest}
      className={`${className}${mine ? ' is-pending' : ''}`}
      disabled={disabled || pending}
      aria-busy={mine || undefined}
    >
      {mine && <span className="spinner" aria-hidden="true" />}
      {children}
    </button>
  );
}
