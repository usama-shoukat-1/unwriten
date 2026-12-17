import { InlineText } from './controls.jsx';
import { sanitizeHtml, isProbablyHtml } from '../../lib/sanitize.js';

/**
 * One component for every editable text on the site.
 * Read mode renders clean markup; edit mode swaps in a borderless input that
 * looks like the final text (WYSIWYG, no admin-looking form fields on canvas).
 */
export function Editable({
  as = 'p',
  value = '',
  onChange,
  editing = false,
  className = '',
  placeholder = 'Click to write…',
  multiline = false,
  rich = false,
  ariaLabel,
}) {
  if (!editing) {
    if (rich) {
      const html = isProbablyHtml(value) ? sanitizeHtml(value) : String(value || '').replace(/\n{2,}/g, '</p><p>').replace(/^/, '<p>').replace(/$/, '</p>');
      if (!value) return null;
      return <div className={`${className} rich`} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    if (!value) return null;
    const Tag = as;
    return <Tag className={className}>{value}</Tag>;
  }

  return (
    <InlineText
      as={as === 'p' || as === 'span' || as === 'h1' || as === 'h2' || as === 'h3' ? as : 'span'}
      value={value}
      onChange={onChange}
      className={className}
      placeholder={placeholder}
      multiline={multiline}
      ariaLabel={ariaLabel}
    />
  );
}

export default Editable;
