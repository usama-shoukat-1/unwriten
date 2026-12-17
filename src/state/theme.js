import { fontStack } from '../model/schema.js';

export function hexToRgba(hex, alpha = 1) {
  if (!hex) return `rgba(0,0,0,${alpha})`;
  let value = hex.replace('#', '').trim();
  if (value.length === 3) value = value.split('').map((c) => c + c).join('');
  const int = parseInt(value, 16);
  if (Number.isNaN(int)) return hex;
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function isLight(hex = '#000') {
  let value = String(hex).replace('#', '');
  if (value.length === 3) value = value.split('').map((c) => c + c).join('');
  const int = parseInt(value, 16);
  if (Number.isNaN(int)) return false;
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6;
}

/** Turn the stored theme object into CSS custom properties. */
export function themeToCssVars(theme) {
  const c = theme.colors;
  const t = theme.type;
  const l = theme.layout;
  const e = theme.effects;
  const base = Number(t.baseSize) || 17;
  const scale = Number(t.scale) || 1.3;
  const step = (n) => `${(base * scale ** n).toFixed(2)}px`;
  const shadow =
    e.shadow === 'deep'
      ? '0 30px 70px -30px rgba(0,0,0,0.8), 0 6px 20px -12px rgba(0,0,0,0.6)'
      : e.shadow === 'soft'
        ? '0 18px 44px -28px rgba(0,0,0,0.7)'
        : 'none';
  const lightMode = isLight(c.bg);
  const animMult = { subtle: 0.65, balanced: 1, cinematic: 1.4 }[theme.motion.intensity] || 1;

  return {
    '--bg': c.bg,
    '--bg-alt': c.bgAlt,
    '--surface': c.surface,
    '--ink': c.ink,
    '--muted': c.muted,
    '--line': c.line,
    '--line-strong': hexToRgba(c.ink, lightMode ? 0.35 : 0.3),
    '--accent': c.accent,
    '--accent-ink': c.accentInk,
    '--accent-soft': hexToRgba(c.accent, lightMode ? 0.14 : 0.16),
    '--accent-line': hexToRgba(c.accent, 0.42),
    '--overlay': hexToRgba(c.bg, 0.72),
    '--font-display': fontStack(theme.fonts.display),
    '--font-body': fontStack(theme.fonts.body),
    '--font-mono': fontStack(theme.fonts.mono),
    '--fs-base': `${base}px`,
    '--fs--1': step(-1),
    '--fs-1': step(1),
    '--fs-2': step(2),
    '--fs-3': step(3),
    '--fs-4': step(4),
    '--fs-5': step(5),
    '--lh': String(t.lineHeight),
    '--tracking': `${t.letterSpacing}em`,
    '--align': t.align,
    '--heading-weight': String(t.headingWeight),
    '--body-weight': String(t.bodyWeight),
    '--maxw': `${l.maxWidth}px`,
    '--textw': `${l.textWidth}px`,
    '--section-space': `${l.sectionSpace}px`,
    '--gutter': `${l.gutter}px`,
    '--radius': `${l.radius}px`,
    '--radius-img': `${l.imageRadius}px`,
    '--border-width': `${e.borderWidth}px`,
    '--shadow': shadow,
    '--hover-lift': e.hover === 'lift' ? '-4px' : '0px',
    '--hairline': `${e.borderWidth}px solid ${c.line}`,
    '--grain-opacity': e.grain ? (lightMode ? '0.035' : '0.05') : '0',
    '--vignette-opacity': e.vignette ? '0.55' : '0',
    '--motion': theme.motion.enabled ? '1' : '0',
    '--anim-mult': String(theme.motion.enabled ? animMult : 0.001),
    '--page-anim': theme.motion.enabled && theme.motion.pageTransitions !== false ? `${(0.6 * animMult).toFixed(2)}s` : '0s',
  };
}

export function applyTheme(theme) {
  const vars = themeToCssVars(theme);
  const root = document.documentElement;
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
  root.dataset.themeLight = isLight(theme.colors.bg) ? 'true' : 'false';
  root.dataset.motion = theme.motion.enabled ? 'on' : 'off';
  root.dataset.motionIntensity = theme.motion.intensity || 'balanced';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.colors.bg);
}
