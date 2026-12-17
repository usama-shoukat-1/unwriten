import { Button, IconButton, TextArea, TextInput, Toggle } from '../../../components/common/controls.jsx';
import { useEditor } from '../../../state/EditorProvider.jsx';

export function FooterPanel() {
  const { draft, patchSite } = useEditor();
  const footer = draft.site.footer;
  const patch = (changes) => patchSite({ footer: { ...footer, ...changes } }, { mergeKey: `footer-${Object.keys(changes).join(',')}` });

  return (
    <div className="panel-stack">
      <section className="panel-block">
        <h3 className="panel-title">Footer</h3>
        <Toggle label="Show footer" checked={footer.show !== false} onChange={(show) => patch({ show })} />
        <TextInput label="Headline" value={footer.headline} onChange={(headline) => patch({ headline })} />
        <TextArea label="Note" value={footer.note} rows={3} onChange={(note) => patch({ note })} />
        <TextInput label="Copyright line" value={footer.copyright} onChange={(copyright) => patch({ copyright })} />
      </section>

      <section className="panel-block">
        <div className="row-between">
          <h3 className="panel-title" style={{ margin: 0 }}>Extra links</h3>
          <Button size="sm" variant="outline" onClick={() => patch({ links: [...(footer.links || []), { label: 'New link', href: 'https://' }] })}>
            + Add link
          </Button>
        </div>
        {(footer.links || []).length === 0 ? <p className="muted small">Navigation links are added automatically. Extra links can point anywhere.</p> : null}
        <div className="stack-sm">
          {(footer.links || []).map((link, index) => (
            <div key={index} className="inline-editor-row">
              <input
                className="input"
                value={link.label}
                placeholder="Label"
                onChange={(event) => {
                  const links = [...footer.links];
                  links[index] = { ...link, label: event.target.value };
                  patch({ links });
                }}
              />
              <input
                className="input"
                value={link.href || ''}
                placeholder="https://"
                onChange={(event) => {
                  const links = [...footer.links];
                  links[index] = { ...link, href: event.target.value };
                  patch({ links });
                }}
              />
              <IconButton label="Remove link" onClick={() => patch({ links: footer.links.filter((_, i) => i !== index) })}>×</IconButton>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export default FooterPanel;
