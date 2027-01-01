import { useId, useState } from 'react';
import { parseNumericInput } from './parseNumericInput';

interface NumericInputProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  onRejected?: () => void;
  onValidInput?: () => void;
  className: string;
  disabled?: boolean;
}

export function NumericInput({
  label,
  value,
  onChange,
  onRejected,
  onValidInput,
  className,
  disabled = false,
}: NumericInputProps) {
  const errorId = useId();
  const [draft, setDraft] = useState(() => String(value));
  const [isEditing, setIsEditing] = useState(false);
  const [invalid, setInvalid] = useState(false);

  const handleChange = (rawValue: string) => {
    setDraft(rawValue);
    const parsed = parseNumericInput(rawValue);
    setInvalid(parsed === null);
    if (parsed === null) return;

    onChange(parsed);
    onValidInput?.();
  };

  const handleBlur = () => {
    const parsed = parseNumericInput(draft);
    setIsEditing(false);
    setInvalid(false);

    if (parsed === null) {
      setDraft(String(value));
      onRejected?.();
      return;
    }

    setDraft(String(parsed));
    onChange(parsed);
  };

  return (
    <>
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        title={invalid ? 'Enter a finite number' : undefined}
        value={isEditing ? draft : String(value)}
        onFocus={() => {
          setIsEditing(true);
          setDraft(String(value));
        }}
        onChange={(event) => {
          handleChange(event.currentTarget.value);
        }}
        onBlur={handleBlur}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
        disabled={disabled}
        className={`${className}${invalid ? ' mp-matrix-input--invalid' : ''}`}
      />
      {invalid ? (
        <span id={errorId} className="sr-only">
          Enter a finite numeric value. The last valid value remains active.
        </span>
      ) : null}
    </>
  );
}
