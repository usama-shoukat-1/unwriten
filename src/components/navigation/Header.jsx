import { useEffect, useState } from 'react';
import { Link, navigate, useRoute } from '../../lib/router.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { navSections } from '../../model/schema.js';
import { IconButton } from '../common/controls.jsx';
import { useLockBody } from '../../lib/hooks.js';

export function Header({ content, onSignIn }) {
  const route = useRoute();
  const { canEdit, isCloud, user } = useArchive();
  const { editing, startEditing } = useEditor();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useLockBody(menuOpen);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [route.path]);

  const items = navSections(content);
  const isActive = (section) => route.segments[0] === 's' && route.segments[1] === section.slug;
  const onHome = route.path === '/';
  const site = content.site;

  return (
    <>
      <header className={`site-header ${scrolled || menuOpen ? 'is-scrolled' : ''}`}>
        <div className="container nav-inner">
          <Link to="/" className="brand" aria-label={`${site.name} — home`}>
            {site.nav?.showMonogram !== false ? (
              <span className="brand-mark" aria-hidden="true">{site.monogram || site.name.slice(0, 1)}</span>
            ) : null}
            <span className="brand-text">
              <span className="brand-name">{site.name}</span>
              {site.subtitle && site.nav?.showLabels !== false ? <span className="brand-sub">{site.subtitle}</span> : null}
            </span>
          </Link>

          <nav className="nav-links" aria-label="Primary">
            {items.map((section) => (
              <Link key={section.id} to={`/s/${section.slug}`} className={`nav-link ${isActive(section) ? 'is-active' : ''}`}>
                {section.navLabel}
              </Link>
            ))}
          </nav>

          <div className="nav-actions">
            {canEdit && !editing ? (
              <button type="button" className="btn btn-ghost btn-sm nav-edit" onClick={startEditing}>
                <span aria-hidden="true">✎</span> Edit
              </button>
            ) : null}
            {isCloud && !user && onSignIn ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onSignIn}>
                Sign in
              </button>
            ) : null}
            <IconButton label="Open menu" className="nav-menu-toggle" onClick={() => setMenuOpen(true)}>
              <span aria-hidden="true" style={{ fontSize: '1.1rem' }}>☰</span>
            </IconButton>
          </div>
        </div>
      </header>

      {menuOpen ? (
        <div className="mobile-menu" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="mobile-menu-head">
            <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
              <span className="brand-mark" aria-hidden="true">{site.monogram || site.name.slice(0, 1)}</span>
              <span className="brand-name">{site.name}</span>
            </Link>
            <IconButton label="Close menu" onClick={() => setMenuOpen(false)}>×</IconButton>
          </div>
          <nav className="mobile-nav" aria-label="Mobile">
            <Link to="/" className="mobile-nav-link" onClick={() => setMenuOpen(false)}>
              <span>Home</span>
              <span className="nav-index">01</span>
            </Link>
            {items.map((section, index) => (
              <Link key={section.id} to={`/s/${section.slug}`} className="mobile-nav-link" onClick={() => setMenuOpen(false)}>
                <span>{section.navLabel}</span>
                <span className="nav-index">{String(index + 2).padStart(2, '0')}</span>
              </Link>
            ))}
          </nav>
          <div className="mobile-menu-foot">
            {site.subtitle ? <p>{site.subtitle}</p> : null}
            {canEdit ? (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setMenuOpen(false);
                  startEditing();
                }}
              >
                Enter Edit Mode
              </button>
            ) : null}
            {isCloud && !user && onSignIn ? (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setMenuOpen(false);
                  onSignIn();
                }}
              >
                Owner sign in
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

export default Header;
