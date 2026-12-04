import { FormEvent, useState } from 'react';

interface Props {
  disabled: boolean;
  onSubmit: (answer: string) => void;
}

export function AnswerForm({ disabled, onSubmit }: Props) {
  const [value, setValue] = useState('');
  const handle = (e: FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onSubmit(value);
    setValue('');
  };
  return (
    <form onSubmit={handle} className="answer-form">
      <input
        aria-label="Your answer"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={disabled}
        placeholder="Speak your answer…"
      />
      <button type="submit" disabled={disabled || !value.trim()}>
        Answer
      </button>
    </form>
  );
}
