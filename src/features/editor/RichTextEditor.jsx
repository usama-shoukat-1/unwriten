import { useEffect, useRef } from 'react';
import { sanitizeHtml, isProbablyHtml, plainToHtml } from '../../lib/sanitize.js';

const TOOLS = [
  { command: 'bold', label: 'B', title: 'Bold', style: { fontWeight: 700 } },
  { command: 'italic', label: 'I', title: 'Italic', style: { fontStyle: 'italic' } },
  { command: 'underline', label: 'U', title: 'Underline', style: { textDecoration: 'underline' } },
  { command: 'formatBlock', value: 'h2', label: 'H2', title: 'Heading' },
  { command: 'formatBlock', value: 'h3', label: 'H3', title: 'Subheading' },
  { command: 'formatBlock', value: 'blockquote', label: '“', title: 'Quote' },
  { command: 'insertUnorderedList', label: '•', title: 'Bullet list' },
  { command: 'insertOrderedList', label: '1.', title: 'Numbered list' },
  { command: 'formatBlock', value: 'p', label: '¶', title: 'Paragraph' },
];

/**
 * Contenteditable rich text with a deliberately small toolbar.
 * The HTML is sanitised on every change before it is stored.
 */
export function RichTextEditor({ value = '', onChange, placeholder = 'Write…', minHeight = 200, label }) {
  const ref = useRef(null);
  const initialised = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || initialised.current) return;
    const html = isProbablyHtml(value) ? sanitizeHtml(value) : plainToHtml(value);
    node.innerHTML = html;
    initialised.current = true;
  }, [value]);

  const emit = () => {
    const node = ref.current;
    if (!node) return;
    onChange?.(sanitizeHtml(node.innerHTML));
  };

  const run = (tool) => {
    ref.current?.focus();
    if (tool.command === 'formatBlock') document.execCommand('formatBlock', false, tool.value);
    else document.execCommand(tool.command, false, tool.value);
    emit();
  };

  return (
    <div className="field">
      {label ? <span className="field-label">{label}</span> : null}
      <div className="rte">
        <div className="rte-toolbar" role="toolbar" aria-label="Formatting">
          {TOOLS.map((tool) => (
            <button key={`${tool.command}-${tool.value || tool.label}`} type="button" title={tool.title} onMouseDown={(event) => event.preventDefault()} onClick={() => run(tool)} style={tool.style}>
              {tool.label}
            </button>
          ))}
          <button
            type="button"
            title="Insert link"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const url = window.prompt('Link URL (https://…)');
              if (!url) return;
              ref.current?.focus();
              document.execCommand('createLink', false, url);
              emit();
            }}
          >
            ↗
          </button>
          <button
            type="button"
            title="Remove formatting"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              ref.current?.focus();
              document.execCommand('removeFormat');
              emit();
            }}
          >
            ⌫
          </button>
        </div>
        <div
          ref={ref}
          className="rte-area rich"
          contentEditable
          suppressContentEditableWarning
          data-placeholder={placeholder}
          style={{ minHeight }}
          onInput={emit}
          onBlur={emit}
          role="textbox"
          aria-multiline="true"
          aria-label={label || 'Rich text'}
        />
      </div>
      <p className="field-hint">Formatting is stored as clean HTML. Paste from Word or Google Docs and it is simplified automatically.</p>
    </div>
  );
}

export default RichTextEditor;
