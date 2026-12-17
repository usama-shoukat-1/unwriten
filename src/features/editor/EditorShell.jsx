import { useState } from 'react';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { Button, IconButton } from '../../components/common/controls.jsx';
import { DesignPanel } from './panels/DesignPanel.jsx';
import { SectionsPanel } from './panels/SectionsPanel.jsx';
import { FooterPanel } from './panels/FooterPanel.jsx';
import { DataPanel } from './panels/DataPanel.jsx';
import { SectionSettings } from './SectionSettings.jsx';
import { AddSectionSheet } from './AddSectionSheet.jsx';
import { DataToolsModal } from '../backup/DataToolsModal.jsx';
import { ManagerModal } from './ManagerModal.jsx';

const TABS = [
  { id: 'design', label: 'Design' },
  { id: 'sections', label: 'Sections' },
  { id: 'footer', label: 'Footer' },
  { id: 'data', label: 'Archive' },
];

export function EditorShell() {
  const editor = useEditor();
  const { dirty, saving, editing, preview, panelTab, setPanelTab, sidebarOpen, setSidebarOpen, selectedSectionId, save, closeEditing, undo, redo, canUndo, canRedo, discard, setPreview, setAddTarget, manager, closeManager } = editor;
  const { content, isCloud, user, adapter } = useArchive();
  const [tools, setTools] = useState(false);

  if (!editing) return null;

  const panel = panelTab === 'design' ? <DesignPanel /> : panelTab === 'sections' ? <SectionsPanel /> : panelTab === 'footer' ? <FooterPanel /> : <DataPanel />;

  return (
    <>
      <div className={`editor-bar ${preview ? 'is-preview' : ''}`}>
        <div className="editor-bar-left">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSidebarOpen(!sidebarOpen)}
            aria-label={sidebarOpen ? 'Hide settings' : 'Show settings'}
            title={sidebarOpen ? 'Hide settings' : 'Show settings'}
          >
            ☰
          </button>
          <span className="editor-brand">
            <span className="editor-brand-dot" />
            {preview ? 'Preview' : 'Editing'} <strong>{content?.site.name || 'THE UNWRITTEN'}</strong>
          </span>
          {dirty && !preview ? <span className="editor-unsaved">Unsaved changes</span> : null}
          {!dirty && !saving ? <span className="editor-saved">All changes saved</span> : null}
        </div>

        <div className="editor-bar-center">
          <IconButton label="Undo (Ctrl+Z)" onClick={undo} disabled={!canUndo}>↺</IconButton>
          <IconButton label="Redo (Ctrl+Shift+Z)" onClick={redo} disabled={!canRedo}>↻</IconButton>
          <span className="editor-bar-sep" />
          <Button size="sm" variant="ghost" onClick={() => setAddTarget((content?.sections || []).length)}>+ Section</Button>
        </div>

        <div className="editor-bar-right">
          {!preview ? (
            <Button size="sm" variant="ghost" className="hide-sm" onClick={() => setTools(true)}>Data</Button>
          ) : null}
          <Button size="sm" variant={preview ? 'primary' : 'outline'} onClick={() => setPreview(!preview)}>
            {preview ? 'Back to editing' : 'Preview'}
          </Button>
          {preview ? null : (
            <>
              <Button size="sm" variant="ghost" className="hide-sm" onClick={discard} title="Discard all changes since entering Edit Mode">Discard</Button>
              <Button size="sm" variant="primary" onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </>
          )}
          <Button
            size="sm"
            variant={preview ? 'outline' : 'ghost'}
            onClick={async () => {
              if (dirty) {
                const saved = await save();
                if (!saved) return;
              }
              await closeEditing({ force: true });
            }}
          >
            Done
          </Button>
          {isCloud && user ? (
            <IconButton
              label={`Sign out ${user.email || ''}`}
              onClick={async () => {
                await adapter.auth.signOut();
              }}
            >
              ⏻
            </IconButton>
          ) : null}
        </div>
      </div>

      {!preview ? (
        <>
          {sidebarOpen ? (
            <aside className="editor-sidebar" aria-label="Site settings">
              <div className="editor-tabs" role="tablist">
                {TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={panelTab === tab.id}
                    className={`editor-tab ${panelTab === tab.id ? 'is-active' : ''}`}
                    onClick={() => setPanelTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="editor-panel">{panel}</div>
            </aside>
          ) : null}
          {selectedSectionId ? <SectionSettings /> : null}
        </>
      ) : (
        <div className="preview-hint">Previewing exactly what visitors see · press <kbd>Esc</kbd> or “Back to editing”</div>
      )}

      <AddSectionSheet />
      {manager ? <ManagerModal kind={manager} onClose={closeManager} /> : null}
      <DataToolsModal open={tools} onClose={() => setTools(false)} />
    </>
  );
}

export default EditorShell;
