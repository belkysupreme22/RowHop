import { useRef, useState } from "react";

const paths = {
  pause: "M9 6v12M15 6v12",
  play: "M7 4l12 8-12 8Z",
  next: "M5 12h14m-6-6 6 6-6 6",
  back: "M19 12H5m6 6-6-6 6-6",
  heart: "M12 21 3 12C-2 5 7 0 12 6c5-6 14-1 9 6Z",
  ticket: "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4V5Z M15 5v3m0 3v2m0 3v3",
  pin: "M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  expand: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5",
  down: "m6 9 6 6 6-6",
  check: "m4 12 5 5L20 6",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Counter({ party, change }: { party: number; change: (n: number) => void }) {
  return (
    <div className="step">
      <button
        type="button"
        aria-label="Remove ticket"
        disabled={party === 1}
        onClick={() => change(party - 1)}
      >
        <Icon name="minus" />
      </button>
      <output>{party}</output>
      <button
        type="button"
        aria-label="Add ticket"
        disabled={party === 6}
        onClick={() => change(party + 1)}
      >
        <Icon name="plus" />
      </button>
    </div>
  );
}
export function Preference({ value, change }: { value: string; change: (v: string) => void }) {
  const [open, toggle] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const choices: Record<string, string> = {
    centre: "Centre",
    aisle: "Aisle",
    value: "Lowest price",
  };
  function close() {
    toggle(false);
    trigger.current?.focus();
  }
  return (
    <fieldset
      className="picker"
      aria-label="Choose seat preference"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) toggle(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <button
        type="button"
        ref={trigger}
        aria-label={`Seat preference · ${choices[value]}`}
        aria-expanded={open}
        onClick={() => toggle(!open)}
      >
        {choices[value]} <Icon name="down" />
      </button>
      {open && (
        <div className="choices">
          {Object.entries(choices).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === value}
              onClick={() => {
                change(id);
                close();
              }}
            >
              {label}
              {id === value && <Icon name="check" />}
            </button>
          ))}
        </div>
      )}
    </fieldset>
  );
}
