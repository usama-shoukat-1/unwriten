import { Link } from '../../lib/router.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { navSections } from '../../model/schema.js';
import { totalPhotos } from '../../model/selectors.js';

export function Footer({ content }) {
  const { isCloud, storageLabel } = useArchive();
  const { editing, setPanelTab, setSidebarOpen } = useEditor();
  const footer = content.site.footer || {};
  if (footer.show === false) return null;
  const items = navSections(content);

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div>
            <h2 className="footer-headline">{footer.headline || content.site.name}</h2>
            {footer.note ? <p className="footer-note">{footer.note}</p> : null}
            {editing ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                style={{ marginTop: 16 }}
                onClick={() => {
                  setSidebarOpen(true);
                  setPanelTab('footer');
                }}
              >
                Edit footer
              </button>
            ) : null}
          </div>
          <nav className="footer-links" aria-label="Footer">
            {items.map((section) => (
              <Link key={section.id} className="footer-link" to={`/s/${section.slug}`}>
                {section.navLabel}
              </Link>
            ))}
            {(footer.links || []).map((link, index) => (
              <a key={`${link.label}-${index}`} className="footer-link" href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="footer-bottom">
          <span>{footer.copyright || `© ${new Date().getFullYear()} ${content.site.name}`}</span>
          <span className="footer-status">
            {totalPhotos(content)} photographs · {isCloud ? 'Published from Supabase' : `Kept in ${storageLabel.toLowerCase()}`}
          </span>
          <span>{content.site.subtitle}</span>
        </div>
      </div>
    </footer>
  );
}

export default Footer;
