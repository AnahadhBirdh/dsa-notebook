import { useId, useRef } from 'react';

export function Help({ label, text }: { label: string; text: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={trigger} type="button" className="feature-help" {...{ popovertarget: id }} aria-label={`What is ${label}?`}>ⓘ</button>
      <span id={id} {...{ popover: 'auto' }} className="feature-help__panel" role="note"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            event.currentTarget.hidePopover();
            trigger.current?.focus();
          }
        }}>
        {text}
      </span>
    </>
  );
}
