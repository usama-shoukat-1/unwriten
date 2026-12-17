/**
 * Small allow-list HTML sanitizer for the rich-text editor.
 * Rich text is authored by the site owner, but rendering raw HTML would still
 * be a needless risk (stored XSS via pasted content), so every write goes
 * through here before it is stored.
 */
const ALLOWED = {
  P: [],
  BR: [],
  STRONG: [],
  B: [],
  EM: [],
  I: [],
  U: [],
  S: [],
  H2: [],
  H3: [],
  H4: [],
  BLOCKQUOTE: [],
  UL: [],
  OL: [],
  LI: [],
  A: ['href', 'title', 'target', 'rel'],
  HR: [],
  FIGURE: [],
  FIGCAPTION: [],
  CODE: [],
  PRE: [],
  SPAN: [],
  DIV: [],
};

const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\/|#)/i;

export function sanitizeHtml(html = '') {
  if (!html) return '';
  if (typeof document === 'undefined') return String(html).replace(/<[^>]*>/g, '');
  const template = document.createElement('template');
  template.innerHTML = String(html);
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const tag = child.tagName.toUpperCase();
      if (!ALLOWED[tag]) {
        // Keep the text, drop the element.
        const text = document.createTextNode(child.textContent || '');
        child.replaceWith(text);
        continue;
      }
      for (const attr of [...child.attributes]) {
        const name = attr.name.toLowerCase();
        if (!ALLOWED[tag].includes(name)) {
          child.removeAttribute(attr.name);
          continue;
        }
        if ((name === 'href' || name === 'src') && !SAFE_URL.test(attr.value.trim())) {
          child.removeAttribute(attr.name);
        }
      }
      if (tag === 'A') {
        child.setAttribute('rel', 'noopener noreferrer');
        if (child.getAttribute('href')?.startsWith('http')) child.setAttribute('target', '_blank');
      }
      walk(child);
    }
  };
  walk(template.content);
  return template.innerHTML;
}

export function htmlToText(html = '') {
  if (!html) return '';
  const text = String(html)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h2|h3|li|blockquote)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

export function isProbablyHtml(value = '') {
  return /<\/?[a-z][\s\S]*>/i.test(String(value));
}

export const plainToHtml = (value = '') =>
  String(value)
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, '<br />')}</p>`)
    .join('');
