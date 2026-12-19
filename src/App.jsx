import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ArchiveProvider, useArchive } from './state/ArchiveProvider.jsx';
import { ToastProvider } from './state/ToastProvider.jsx';
import { ConfirmProvider } from './components/common/ConfirmProvider.jsx';
import { EditorProvider, useEditor } from './state/EditorProvider.jsx';
import { useRoute, Link } from './lib/router.jsx';
import { Header } from './components/navigation/Header.jsx';
import { Footer } from './components/navigation/Footer.jsx';
import { HomePage } from './pages/HomePage.jsx';
import { SectionPage } from './pages/SectionPage.jsx';
import { AlbumPage } from './pages/AlbumPage.jsx';
import { ThoughtPage } from './pages/ThoughtPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage.jsx';
import { EditorShell } from './features/editor/EditorShell.jsx';
import { MediaPickerModal } from './features/media/MediaPickerModal.jsx';
import { SignInModal } from './features/auth/SignInModal.jsx';
import { DataToolsModal } from './features/backup/DataToolsModal.jsx';
import { normalizeContent, defaultContent } from './model/schema.js';
import { useToast } from './state/ToastProvider.jsx';
import { loadSampleContent } from './services/samples.js';
import { applyTheme } from './state/theme.js';
import { Spinner } from './components/common/controls.jsx';
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx';

function ScrollProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const height = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(height > 0 ? Math.min(1, window.scrollY / height) : 0);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);
  return (
    <div className="scroll-progress" aria-hidden="true">
      <span style={{ transform: `scaleX(${progress})` }} />
    </div>
  );
}

function Site() {
  const archive = useArchive();
  const { content, status, error, reload, canEdit, isCloud, user, setContent } = archive;
  const editor = useEditor();
  const toast = useToast();
  const { viewContent, editing, preview } = editor;
  const route = useRoute();
  const [signInOpen, setSignInOpen] = useState(false);
  const [dataToolsOpen, setDataToolsOpen] = useState(false);
  const [welcomeVisible, setWelcomeVisible] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);

  // First run: give the editor something to work with, in memory only.
  useEffect(() => {
    if (status !== 'ready' || bootstrapped) return;
    if (!content) {
      setContent(normalizeContent(defaultContent()));
      if (!isCloud || user) setWelcomeVisible(true);
    }
    setBootstrapped(true);
  }, [status, content, bootstrapped, setContent, isCloud, user]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [route.path]);

  useEffect(() => {
    document.documentElement.dataset.preview = preview ? 'true' : 'false';
  }, [preview]);

  // Scroll reveals are opt-in: only hide content once we know the observer
  // exists. Without JavaScript, or with reduced motion, everything is visible.
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (typeof IntersectionObserver === 'undefined') return undefined;
    root.dataset.reveal = 'on';
    return () => {
      delete root.dataset.reveal;
    };
  }, []);

  const site = content?.site;

  // Live design tokens: while editing (or previewing) the draft theme is the
  // one on screen, so colour and type changes are visible immediately.
  useEffect(() => {
    const theme = (editing || preview ? editor.draft?.site?.theme : null) || content?.site?.theme;
    if (theme) applyTheme(theme);
  }, [editing, preview, editor.draft?.site?.theme, content?.site?.theme]);

  useEffect(() => {
    if (site?.name) document.title = `${site.name} — a personal archive`;
  }, [site?.name]);

  const page = useMemo(() => {
    const [first, second] = route.segments;
    if (!first) return <HomePage />;
    if (first === 's' && second) return <SectionPage slug={second} />;
    // Albums live in Memories; an old /gallery/:id link still resolves.
    if (first === 'memories' && second) return <AlbumPage albumId={second} />;
    if (first === 'gallery' && second) return <AlbumPage albumId={second} />;
    if (first === 'thoughts' && second) return <ThoughtPage thoughtId={second} />;
    return <NotFoundPage />;
  }, [route.path]);

  if (status === 'loading' && !content) {
    return (
      <div className="page-loading">
        <Spinner label="Opening the archive" />
        <span>Opening the archive</span>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="page-loading">
        <p className="eyebrow">The archive could not open</p>
        <p className="muted" style={{ maxWidth: '48ch', textAlign: 'center', textTransform: 'none', letterSpacing: 0, fontSize: '0.95rem' }}>
          {error}
        </p>
        <button type="button" className="btn btn-outline" onClick={reload}>
          Try again
        </button>
        {isCloud ? <p className="muted small" style={{ textTransform: 'none' }}>Check the Supabase URL and anon key in your environment.</p> : null}
      </div>
    );
  }

  if (!viewContent) {
    return (
      <div className="page-loading">
        <Spinner />
      </div>
    );
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <ScrollProgress />
      <div className="shell">
        {viewContent.site.nav?.position !== 'none' ? (
          <Header content={viewContent} onSignIn={() => setSignInOpen(true)} />
        ) : null}

        <main id="main" className="site-main">
          {page}
        </main>

        <Footer content={viewContent} />
      </div>

      {!editing && canEdit ? (
        <button type="button" className="edit-fab" onClick={editor.startEditing} title="Enter Edit Mode">
          <span aria-hidden="true">✎</span>
          <span className="edit-fab-label">Edit</span>
        </button>
      ) : null}

      <EditorShell />
      <MediaPickerModal />
      <SignInModal open={signInOpen} onClose={() => setSignInOpen(false)} />

      <DataToolsModal open={dataToolsOpen} onClose={() => setDataToolsOpen(false)} />

      {welcomeVisible ? (
        <div className="welcome-layer">
          <div className="welcome-panel">
            <p className="eyebrow eyebrow-accent">Welcome</p>
            <h1 className="welcome-title">This is your unwritten archive.</h1>
            <p className="welcome-text">
              Everything you add lives {isCloud ? 'in your Supabase project' : 'in this browser'} — photographs, memories, writing, timeline chapters and
              goals. Nothing is published anywhere you do not choose.
            </p>
            <div className="welcome-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setWelcomeVisible(false);
                  editor.startEditing();
                }}
              >
                Start editing
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={async () => {
                  setWelcomeVisible(false);
                  editor.startEditing();
                  try {
                    await loadSampleContent(editor, archive.adapter, (label) => toast.info(label, { timeout: 1600 }));
                    toast.success('Sample content added. Remove it any time from the Archive panel.');
                  } catch (error) {
                    toast.error(error.message || 'Sample content could not be loaded. You can still start from an empty archive.');
                  }
                }}
              >
                Start with sample content
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => {
                  setWelcomeVisible(false);
                  setDataToolsOpen(true);
                }}
              >
                Import or recover old data
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setWelcomeVisible(false)}>
                Look around first
              </button>
            </div>
            <p className="welcome-note muted small">
              If you used the previous version of THE UNWRITTEN, use “Import or recover old data” — nothing from the old archive is deleted.
            </p>
          </div>
        </div>
      ) : null}

      {isCloud && !user ? (
        <div className="cloud-note">
          <span>Read-only view</span>
          <button type="button" className="text-link" onClick={() => setSignInOpen(true)}>
            Owner sign in
          </button>
        </div>
      ) : null}
    </>
  );
}

export function App() {
  return (
    <ArchiveProvider>
      <ToastProvider>
        <ConfirmProvider>
          <EditorProvider>
            <ErrorBoundary>
              <Site />
            </ErrorBoundary>
          </EditorProvider>
        </ConfirmProvider>
      </ToastProvider>
    </ArchiveProvider>
  );
}

export default App;
