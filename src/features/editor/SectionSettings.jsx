import { useState } from 'react';
import { Button, ColorInput, Disclosure, IconButton, Segmented, Select, Slider, TextArea, TextInput, Toggle } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { SECTION_TYPES } from '../../model/schema.js';
import { ImageField } from './ImageField.jsx';
import { BlockEditor } from './BlockEditor.jsx';
import { ManagerModal } from './ManagerModal.jsx';
import { slugify } from '../../lib/id.js';

const ASPECTS = [
  { value: '4 / 5', label: 'Portrait' },
  { value: '1 / 1', label: 'Square' },
  { value: '4 / 3', label: 'Landscape' },
  { value: '16 / 9', label: 'Wide' },
];

export function SectionSettings() {
  const editor = useEditor();
  const { draft, selectedSectionId, setSelectedSectionId, patchSection, patchSectionContent, deleteSection, duplicateSection } = editor;
  const [manager, setManager] = useState(null);
  const section = draft.sections.find((item) => item.id === selectedSectionId);
  if (!section) return null;

  const c = section.content;
  const patch = (changes) => patchSection(section.id, changes, { mergeKey: `${section.id}-settings-${Object.keys(changes).join(',')}` });
  const patchContent = (changes) => patchSectionContent(section.id, changes, { mergeKey: `${section.id}-content-${Object.keys(changes).join(',')}` });
  const patchLayout = (changes) => patchSection(section.id, { layout: { ...section.layout, ...changes } }, { mergeKey: `${section.id}-layout` });
  const patchBg = (changes) => patchSection(section.id, { background: { ...section.background, ...changes } }, { mergeKey: `${section.id}-bg` });

  return (
    <aside className="settings-drawer" aria-label="Section settings">
      <header className="settings-head">
        <div>
          <p className="eyebrow">{SECTION_TYPES[section.type]?.label}</p>
          <h2 className="settings-title">{section.title || section.navLabel || 'Section'}</h2>
        </div>
        <div className="row gap-4">
          <IconButton label="Duplicate section" onClick={() => duplicateSection(section.id)}>⧉</IconButton>
          <IconButton label="Close settings" onClick={() => setSelectedSectionId(null)}>×</IconButton>
        </div>
      </header>

      <div className="settings-body">
        <Disclosure title="Heading & text" defaultOpen>
          <TextInput label="Eyebrow" value={section.eyebrow} onChange={(eyebrow) => patch({ eyebrow })} placeholder="Small label above the title" />
          <TextInput label="Heading" value={section.title} onChange={(title) => patch({ title })} />
          <TextArea label="Description" rows={3} value={section.description} onChange={(description) => patch({ description })} />
        </Disclosure>

        {section.type === 'hero' ? (
          <Disclosure title="Hero" defaultOpen>
            <TextInput label="Kicker" value={c.kicker} onChange={(kicker) => patchContent({ kicker })} />
            <TextArea label="Headline" rows={2} value={c.headline} onChange={(headline) => patchContent({ headline })} />
            <TextArea label="Subheadline" rows={3} value={c.subheadline} onChange={(subheadline) => patchContent({ subheadline })} />
            <TextInput label="Button label" value={c.ctaLabel} onChange={(ctaLabel) => patchContent({ ctaLabel })} />
            <TextInput label="Button target" value={c.ctaTarget} onChange={(ctaTarget) => patchContent({ ctaTarget })} hint="A section slug such as “memories”, or a full URL. Leave blank to link to the next section." />
            <Toggle label="Show the button" checked={c.showCta !== false} onChange={(showCta) => patchContent({ showCta })} />
            <ImageField label="Hero photograph" value={c.imageId} onChange={(imageId) => patchContent({ imageId })} ratio="4 / 5" />
            <Segmented
              label="Layout"
              value={c.layout || 'split'}
              onChange={(layout) => patchContent({ layout })}
              options={[
                { value: 'split', label: 'Split' },
                { value: 'overlay', label: 'Full bleed' },
                { value: 'center', label: 'Centred' },
              ]}
            />
            <Segmented
              label="Height"
              value={c.height || 'tall'}
              onChange={(height) => patchContent({ height })}
              options={[
                { value: 'short', label: 'Short' },
                { value: 'tall', label: 'Full screen' },
              ]}
            />
            <Toggle label="Show scroll hint" checked={c.showScrollHint !== false} onChange={(showScrollHint) => patchContent({ showScrollHint })} />
          </Disclosure>
        ) : null}

        {section.type === 'gallery' ? (
          <Disclosure title="Gallery" defaultOpen>
            <Segmented
              label="Layout"
              value={c.variant || 'editorial'}
              onChange={(variant) => patchContent({ variant })}
              options={[
                { value: 'editorial', label: 'Editorial' },
                { value: 'grid', label: 'Grid' },
                { value: 'masonry', label: 'Masonry' },
              ]}
              hint="Applies to albums that do not set their own layout."
            />
            <Toggle label="Show filters" checked={c.showFilters !== false} onChange={(showFilters) => patchContent({ showFilters })} />
            <Toggle label="Show album descriptions" checked={c.showAlbumMeta !== false} onChange={(showAlbumMeta) => patchContent({ showAlbumMeta })} />
            <Toggle label="Show captions in albums" checked={c.showCaptions !== false} onChange={(showCaptions) => patchContent({ showCaptions })} />
            <Button size="sm" variant="outline" onClick={() => setManager('albums')}>Manage albums & photographs</Button>
          </Disclosure>
        ) : null}

        {section.type === 'memories' ? (
          <Disclosure title="Memories" defaultOpen>
            <Segmented
              label="Layout"
              value={c.variant === 'list' ? 'list' : 'editorial'}
              onChange={(variant) => patchContent({ variant })}
              options={[
                { value: 'editorial', label: 'Editorial mosaic' },
                { value: 'list', label: 'Index' },
              ]}
              hint="The mosaic varies width, height and offset for every memory."
            />
            <Slider label="Limit on home page" value={c.limit || 0} min={0} max={24} onChange={(limit) => patchContent({ limit })} hint="0 shows everything." />
            <Toggle label="Highlight featured memories" checked={c.showFeatured !== false} onChange={(showFeatured) => patchContent({ showFeatured })} />
            <Button size="sm" variant="outline" onClick={() => setManager('memories')}>Manage memories</Button>
          </Disclosure>
        ) : null}

        {section.type === 'thoughts' ? (
          <Disclosure title="Writing" defaultOpen>
            <Segmented
              label="Layout"
              value={c.variant || 'editorial'}
              onChange={(variant) => patchContent({ variant })}
              options={[
                { value: 'editorial', label: 'Editorial list' },
                { value: 'list', label: 'Compact list' },
              ]}
            />
            <Slider label="Limit on home page" value={c.limit || 0} min={0} max={24} onChange={(limit) => patchContent({ limit })} hint="0 shows everything." />
            <Button size="sm" variant="outline" onClick={() => setManager('thoughts')}>Manage writing</Button>
          </Disclosure>
        ) : null}

        {section.type === 'journey' ? (
          <Disclosure title="Journey" defaultOpen>
            <Segmented
              label="Orientation"
              value={c.orientation || 'vertical'}
              onChange={(orientation) => patchContent({ orientation })}
              options={[
                { value: 'vertical', label: 'Vertical' },
                { value: 'horizontal', label: 'Horizontal' },
              ]}
            />
            <Segmented
              label="Entries"
              value={c.source || 'manual'}
              onChange={(source) => patchContent({ source })}
              options={[
                { value: 'manual', label: 'Manual' },
                { value: 'auto', label: 'From memories' },
                { value: 'both', label: 'Both' },
              ]}
              hint="Manual chapters are written by hand; automatic entries group memories by year."
            />
            <Button size="sm" variant="outline" onClick={() => setManager('chapters')}>Manage chapters</Button>
          </Disclosure>
        ) : null}

        {section.type === 'someday' ? (
          <Disclosure title="Someday" defaultOpen>
            <Segmented
              label="Layout"
              value={c.variant || 'list'}
              onChange={(variant) => patchContent({ variant })}
              options={[
                { value: 'list', label: 'List' },
                { value: 'cards', label: 'Cards' },
              ]}
            />
            <Toggle label="Show progress bars" checked={c.showProgress !== false} onChange={(showProgress) => patchContent({ showProgress })} />
            <Toggle label="Show completed goals" checked={c.showCompleted !== false} onChange={(showCompleted) => patchContent({ showCompleted })} />
            <Button size="sm" variant="outline" onClick={() => setManager('goals')}>Manage goals</Button>
          </Disclosure>
        ) : null}

        {section.type === 'quote' ? (
          <Disclosure title="Quote" defaultOpen>
            <TextArea label="Quote" rows={3} value={c.text} onChange={(text) => patchContent({ text })} />
            <TextInput label="Attribution" value={c.attribution || ''} onChange={(attribution) => patchContent({ attribution })} />
          </Disclosure>
        ) : null}

        {section.type === 'blocks' ? (
          <Disclosure title="Content blocks" defaultOpen>
            <BlockEditor section={section} />
          </Disclosure>
        ) : null}

        <Disclosure title="Layout">
          <Segmented
            label="Container width"
            value={section.layout.width || 'wide'}
            onChange={(width) => patchLayout({ width })}
            options={[
              { value: 'narrow', label: 'Narrow' },
              { value: 'wide', label: 'Wide' },
              { value: 'full', label: 'Full' },
            ]}
          />
          <Slider label="Columns" value={section.layout.columns || 3} min={1} max={5} onChange={(columns) => patchLayout({ columns })} />
          <Slider label="Gap" value={section.layout.gap || 28} min={0} max={64} step={2} suffix="px" onChange={(gap) => patchLayout({ gap })} />
          <Select label="Image aspect" value={section.layout.aspect || '4 / 5'} onChange={(aspect) => patchLayout({ aspect })} options={ASPECTS} />
          <Segmented
            label="Text alignment"
            value={section.layout.align || 'left'}
            onChange={(align) => patchLayout({ align })}
            options={[
              { value: 'left', label: 'Left' },
              { value: 'center', label: 'Centre' },
            ]}
          />
          <Toggle label="Compact vertical spacing" checked={section.layout.paddingTop === 0} onChange={(compact) => patchLayout({ paddingTop: compact ? 0 : null })} />
        </Disclosure>

        <Disclosure title="Background">
          <Segmented
            label="Type"
            value={section.background.type || 'none'}
            onChange={(type) => patchBg({ type })}
            options={[
              { value: 'none', label: 'None' },
              { value: 'color', label: 'Colour' },
              { value: 'image', label: 'Image' },
            ]}
          />
          {section.background.type === 'color' ? <ColorInput label="Background colour" value={section.background.color || '#000000'} onChange={(color) => patchBg({ color })} /> : null}
          {section.background.type === 'image' ? (
            <>
              <ImageField label="Background image" value={section.background.imageId} onChange={(imageId) => patchBg({ imageId })} ratio="16 / 9" />
              <Slider label="Dark overlay" value={Math.round((section.background.overlay ?? 0.6) * 100)} min={0} max={95} suffix="%" onChange={(value) => patchBg({ overlay: value / 100 })} />
            </>
          ) : null}
        </Disclosure>

        <Disclosure title="Page & navigation">
          <TextInput label="Navigation label" value={section.navLabel} onChange={(navLabel) => patch({ navLabel })} />
          <TextInput label="Page address" value={section.slug} onChange={(slug) => patch({ slug: slugify(slug) })} hint={`…/#/s/${section.slug}`} />
          <Toggle label="Show in navigation" checked={section.showInNav} onChange={(showInNav) => patch({ showInNav })} />
          <Toggle label="Include on home page" checked={section.showOnHome !== false} onChange={(showOnHome) => patch({ showOnHome })} />
          <Toggle label="Visible on the website" checked={section.visible !== false} onChange={(visible) => patch({ visible })} />
        </Disclosure>

        <div className="settings-danger">
          <Button variant="ghost" size="sm" onClick={() => duplicateSection(section.id)}>Duplicate section</Button>
          <Button variant="danger" size="sm" onClick={() => deleteSection(section.id)}>Delete section</Button>
        </div>
      </div>

      {manager ? <ManagerModal kind={manager} onClose={() => setManager(null)} /> : null}
    </aside>
  );
}

export default SectionSettings;
