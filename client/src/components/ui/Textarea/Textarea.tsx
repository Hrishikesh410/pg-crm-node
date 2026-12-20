import React, { forwardRef, useId } from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    label,
    error,
    hint,
    required,
    id,
    className = '',
    containerClassName = '',
    'aria-describedby': ariaDescribedBy,
    ...props
  },
  ref
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;

  const describedBy =
    [ariaDescribedBy, error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') ||
    undefined;

  const control = (
    <textarea
      ref={ref}
      id={textareaId}
      required={required}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={`input-field min-h-[84px] py-2.5 ${
        error ? 'border-rose-500 focus-visible:border-rose-500 focus-visible:ring-rose-500/25' : ''
      } ${className}`}
      {...props}
    />
  );

  if (!label && !error && !hint) {
    return containerClassName ? <div className={containerClassName}>{control}</div> : control;
  }

  return (
    <div className={containerClassName}>
      {label && (
        <label
          htmlFor={textareaId}
          className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300 sm:text-sm"
        >
          {label}
          {required && (
            <span className="ml-0.5 text-rose-500" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      {control}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
});
