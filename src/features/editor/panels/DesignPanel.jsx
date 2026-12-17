import { ColorInput, Disclosure, Segmented, Select, Slider, TextInput, Toggle } from '../../../components/common/controls.jsx';
import { useEditor } from '../../../state/EditorProvider.jsx';
import { FONT_CHOICES, THEME_PRESETS } from '../../../model/schema.js';

export function DesignPanel() {
  const { draft, patchSite, setTheme } = useEditor();
  const site = draft.site;
  const theme = site.theme;
  const set = (path, options) => setTheme(path, options);

  const color = (key) => (value) => set({ colors: { [key]: value } }, { mergeKey: `color-${key}` });
  const type = (key, options) => (value) => set({ type: { [key]: value } }, { mergeKey: `type-${key}`, ...options });
  const layout = (key) => (value) => set({ layout: { [key]: value } }, { mergeKey: `layout-${key}` });
  const effects = (key) => (value) => set({ effects: { [key]: value } }, { mergeKey: `fx-${key}` });
  const motion = (key) => (value) => set({ motion: { [key]: value } }, { mergeKey: `motion-${key}` });

  const applyPreset = (preset) => {
    setTheme({ colors: { ...preset.colors }, fonts: { ...preset.fonts } });
  };

  return (
    <div className="panel-stack">
      <section className="panel-block">
        <h3 className="panel-title">Identity</h3>
        <TextInput label="Website name" value={site.name} onChange={(name) => patchSite({ name }, { mergeKey: 'site-name' })} />
        <TextInput label="Subtitle" value={site.subtitle} onChange={(subtitle) => patchSite({ subtitle }, { mergeKey: 'site-subtitle' })} />
        <TextInput label="Monogram" value={site.monogram} maxLength={2} onChange={(monogram) => patchSite({ monogram }, { mergeKey: 'site-monogram' })} hint="One or two characters in the header circle." />
      </section>

      <section className="panel-block">
        <h3 className="panel-title">Theme presets</h3>
        <div className="preset-grid">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`preset ${theme.colors.bg === preset.colors.bg && theme.colors.accent === preset.colors.accent ? 'is-active' : ''}`}
              onClick={() => applyPreset(preset)}
            >
              <span className="preset-swatches">
                {[preset.colors.bg, preset.colors.surface, preset.colors.accent, preset.colors.ink].map((hex) => (
                  <span key={hex} style={{ background: hex }} />
                ))}
              </span>
              <span className="preset-label">{preset.label}</span>
            </button>
          ))}
        </div>
      </section>

      <Disclosure title="Colours" defaultOpen>
        <div className="form-grid-2">
          <ColorInput label="Background" value={theme.colors.bg} onChange={color('bg')} />
          <ColorInput label="Background alt" value={theme.colors.bgAlt} onChange={color('bgAlt')} />
          <ColorInput label="Surface" value={theme.colors.surface} onChange={color('surface')} />
          <ColorInput label="Text" value={theme.colors.ink} onChange={color('ink')} />
          <ColorInput label="Muted text" value={theme.colors.muted} onChange={color('muted')} />
          <ColorInput label="Accent" value={theme.colors.accent} onChange={color('accent')} />
          <ColorInput label="Text on accent" value={theme.colors.accentInk} onChange={color('accentInk')} />
          <ColorInput label="Hairline / borders" value={theme.colors.line} onChange={color('line')} hint="Any CSS colour, including rgba()." />
        </div>
      </Disclosure>

      <Disclosure title="Typography" defaultOpen>
        <Select label="Display font (headings)" value={theme.fonts.display} onChange={(value) => set({ fonts: { display: value } })} options={FONT_CHOICES.map((font) => ({ value: font.id, label: font.label }))} />
        <Select label="Body font" value={theme.fonts.body} onChange={(value) => set({ fonts: { body: value } })} options={FONT_CHOICES.map((font) => ({ value: font.id, label: font.label }))} />
        <Select label="Label / mono font" value={theme.fonts.mono} onChange={(value) => set({ fonts: { mono: value } })} options={FONT_CHOICES.map((font) => ({ value: font.id, label: font.label }))} />
        <Slider label="Base text size" value={theme.type.baseSize} min={14} max={22} step={0.5} suffix="px" onChange={type('baseSize')} />
        <Slider label="Heading scale" value={theme.type.scale} min={1.1} max={1.6} step={0.01} onChange={type('scale')} />
        <Slider label="Line height" value={theme.type.lineHeight} min={1.3} max={2.1} step={0.02} onChange={type('lineHeight')} />
        <Slider label="Letter spacing" value={theme.type.letterSpacing} min={-0.03} max={0.08} step={0.002} onChange={type('letterSpacing')} />
        <Slider label="Heading weight" value={theme.type.headingWeight} min={300} max={700} step={100} onChange={type('headingWeight')} />
        <Segmented
          label="Body text alignment"
          value={theme.type.align}
          onChange={type('align')}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Centre' },
          ]}
        />
      </Disclosure>

      <Disclosure title="Layout & spacing">
        <Slider label="Content width" value={theme.layout.maxWidth} min={880} max={1600} step={20} suffix="px" onChange={layout('maxWidth')} />
        <Slider label="Reading column" value={theme.layout.textWidth} min={480} max={900} step={10} suffix="px" onChange={layout('textWidth')} />
        <Slider label="Space between sections" value={theme.layout.sectionSpace} min={40} max={260} step={4} suffix="px" onChange={layout('sectionSpace')} />
        <Slider label="Page gutter" value={theme.layout.gutter} min={16} max={72} step={2} suffix="px" onChange={layout('gutter')} />
        <Slider label="Corner radius" value={theme.layout.radius} min={0} max={24} step={1} suffix="px" onChange={layout('radius')} />
        <Slider label="Image radius" value={theme.layout.imageRadius} min={0} max={28} step={1} suffix="px" onChange={layout('imageRadius')} />
      </Disclosure>

      <Disclosure title="Borders & effects">
        <Slider label="Border thickness" value={theme.effects.borderWidth} min={0} max={3} step={1} suffix="px" onChange={effects('borderWidth')} />
        <Segmented
          label="Shadow depth"
          value={theme.effects.shadow}
          onChange={effects('shadow')}
          options={[
            { value: 'none', label: 'None' },
            { value: 'soft', label: 'Soft' },
            { value: 'deep', label: 'Deep' },
          ]}
        />
        <Segmented
          label="Hover behaviour"
          value={theme.effects.hover}
          onChange={effects('hover')}
          options={[
            { value: 'none', label: 'Still' },
            { value: 'lift', label: 'Lift' },
          ]}
        />
        <Toggle label="Film grain" hint="A faint texture over the whole site." checked={theme.effects.grain} onChange={effects('grain')} />
        <Toggle label="Vignette" checked={theme.effects.vignette} onChange={effects('vignette')} />
      </Disclosure>

      <Disclosure title="Animation">
        <Toggle label="Animations" hint="Turn everything off for a completely still site." checked={theme.motion.enabled} onChange={motion('enabled')} />
        <Segmented
          label="Intensity"
          value={theme.motion.intensity}
          onChange={motion('intensity')}
          options={[
            { value: 'subtle', label: 'Subtle' },
            { value: 'balanced', label: 'Balanced' },
            { value: 'cinematic', label: 'Cinematic' },
          ]}
        />
        <Toggle label="Scroll reveal" checked={theme.motion.reveal} onChange={motion('reveal')} />
        <Toggle label="Parallax" checked={theme.motion.parallax} onChange={motion('parallax')} />
        <Toggle label="Page transitions" checked={theme.motion.pageTransitions} onChange={motion('pageTransitions')} />
        <p className="field-hint">Visitors who prefer reduced motion always get a still site, whatever is set here.</p>
      </Disclosure>

      <Disclosure title="Navigation">
        <Select
          label="Navigation position"
          value={site.nav.position}
          onChange={(position) => patchSite({ nav: { ...site.nav, position } })}
          options={[
            { value: 'top', label: 'Fixed at the top' },
            { value: 'none', label: 'No navigation bar' },
          ]}
        />
        <Toggle label="Show subtitle under the name" checked={site.nav.showLabels !== false} onChange={(value) => patchSite({ nav: { ...site.nav, showLabels: value } })} />
      </Disclosure>
    </div>
  );
}

export default DesignPanel;
