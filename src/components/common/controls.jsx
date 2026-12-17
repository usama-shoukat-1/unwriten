import { useEffect, useId, useRef, useState } from 'react';

export function Button({ variant = 'default', size = 'md', className = '', as: Tag = 'button', children, icon, ...rest }) {
  const props = Tag === 'button' ? { type: 'button', ...rest } : rest;
  return (
    <Tag className={`btn btn-${variant} btn-${size} ${className}`} {...props}>
      {icon ? <span className="btn-icon" aria-hidden="true">{icon}</span> : null}
      {children}
    </Tag>
  );
}

export function IconButton({ label, children, className = '', ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      {children}
    </button>
  );
}

export function Field({ label, hint, children, id, className = '', inline = false }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div className={`field ${inline ? 'field-inline' : ''} ${className}`}>
      {label ? (
        <label className="field-label" htmlFor={fieldId}>
          {label}
        </label>
      ) : null}
      {children({ id: fieldId })}
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function TextInput({ label, hint, value = '', onChange, placeholder, type = 'text', ...rest }) {
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <input
          id={id}
          className="input"
          type={type}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(event) => onChange?.(event.target.value, event)}
          {...rest}
        />
      )}
    </Field>
  );
}

export function TextArea({ label, hint, value = '', onChange, rows = 4, placeholder, mono = false, ...rest }) {
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <textarea
          id={id}
          className={`input textarea ${mono ? 'mono' : ''}`}
          rows={rows}
          value={value ?? ''}
          placeholder={placeholder}
          onChange={(event) => onChange?.(event.target.value, event)}
          {...rest}
        />
      )}
    </Field>
  );
}

export function Select({ label, hint, value, onChange, options = [], children, ...rest }) {
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <select id={id} className="input select" value={value ?? ''} onChange={(event) => onChange?.(event.target.value)} {...rest}>
          {children ||
            options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
        </select>
      )}
    </Field>
  );
}

export function Slider({ label, hint, value, onChange, min = 0, max = 100, step = 1, suffix = '' }) {
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <div className="slider-row">
          <input
            id={id}
            className="slider"
            type="range"
            min={min}
            max={max}
            step={step}
            value={Number(value) || 0}
            onChange={(event) => onChange?.(Number(event.target.value))}
          />
          <span className="slider-value">
            {value}
            {suffix}
          </span>
        </div>
      )}
    </Field>
  );
}

export function Toggle({ label, hint, checked, onChange, id }) {
  const autoId = useId();
  const fieldId = id || autoId;
  return (
    <div className="toggle-row">
      <div className="toggle-copy">
        <label className="field-label" htmlFor={fieldId}>
          {label}
        </label>
        {hint ? <p className="field-hint">{hint}</p> : null}
      </div>
      <button
        id={fieldId}
        type="button"
        role="switch"
        aria-checked={Boolean(checked)}
        className={`switch ${checked ? 'is-on' : ''}`}
        onClick={() => onChange?.(!checked)}
      >
        <span className="switch-knob" />
      </button>
    </div>
  );
}

export function ColorInput({ label, value, onChange, hint }) {
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <div className="color-row">
          <input
            id={id}
            type="color"
            className="color-swatch"
            value={/^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000'}
            onChange={(event) => onChange?.(event.target.value)}
          />
          <input className="input mono" value={value || ''} onChange={(event) => onChange?.(event.target.value)} />
        </div>
      )}
    </Field>
  );
}

export function Segmented({ label, value, onChange, options = [], hint, allowEmpty = false }) {
  return (
    <Field label={label} hint={hint}>
      {() => (
        <div className="segmented" role="group" aria-label={label}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              className={`segment ${value === option.value ? 'is-active' : ''}`}
              aria-pressed={value === option.value}
              onClick={() => onChange?.(allowEmpty && value === option.value ? null : option.value)}
              title={option.hint || option.label}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </Field>
  );
}

export function TagInput({ label, hint, tags = [], onChange, placeholder = 'Add a tag and press Enter' }) {
  const [text, setText] = useState('');
  const add = () => {
    const value = text.trim();
    if (!value) return;
    if (!tags.includes(value)) onChange?.([...tags, value]);
    setText('');
  };
  return (
    <Field label={label} hint={hint}>
      {({ id }) => (
        <div className="tag-input">
          <div className="tag-list">
            {tags.map((tag) => (
              <span className="tag" key={tag}>
                {tag}
                <button type="button" onClick={() => onChange?.(tags.filter((t) => t !== tag))} aria-label={`Remove ${tag}`}>
                  ×
                </button>
              </span>
            ))}
          </div>
          <input
            id={id}
            className="input"
            value={text}
            placeholder={placeholder}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ',') {
                event.preventDefault();
                add();
              }
              if (event.key === 'Backspace' && !text && tags.length) onChange?.(tags.slice(0, -1));
            }}
            onBlur={add}
          />
        </div>
      )}
    </Field>
  );
}

export function EmptyState({ title, message, action, icon = '◇' }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">{icon}</span>
      <h3 className="empty-title">{title}</h3>
      {message ? <p className="empty-message">{message}</p> : null}
      {action ? <div className="empty-action">{action}</div> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading' }) {
  return (
    <span className="spinner" role="status" aria-label={label}>
      <span className="spinner-ring" />
    </span>
  );
}

export function ProgressBar({ value = 0, label }) {
  const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <div className="progress">
      {label ? <div className="progress-label">{label}</div> : null}
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function Disclosure({ title, children, defaultOpen = false, badge }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`disclosure ${open ? 'is-open' : ''}`}>
      <button type="button" className="disclosure-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span>{title}</span>
        {badge ? <span className="disclosure-badge">{badge}</span> : null}
        <span className="disclosure-caret" aria-hidden="true">
          ⌄
        </span>
      </button>
      {open ? <div className="disclosure-body">{children}</div> : null}
    </div>
  );
}

export function InlineText({ value, onChange, className = '', placeholder, multiline = false, ariaLabel, as = 'span' }) {
  const ref = useRef(null);
  const Tag = ['h1', 'h2', 'h3', 'h4', 'p', 'span', 'div', 'blockquote'].includes(as) ? as : 'span';

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${node.scrollHeight + 2}px`;
  }, [value]);

  return (
    <Tag className={`editable ${className}`}>
      <textarea
        ref={ref}
        className="inline-text"
        value={value ?? ''}
        placeholder={placeholder}
        aria-label={ariaLabel || placeholder || 'Editable text'}
        rows={1}
        spellCheck
        onChange={(event) => onChange?.(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !multiline) {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
    </Tag>
  );
}

export function Dropdown({ label, children, align = 'left' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event) => {
      if (!ref.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);
  return (
    <div className={`dropdown dropdown-${align}`} ref={ref}>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {label}
      </button>
      {open ? (
        <div className="dropdown-menu" role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
