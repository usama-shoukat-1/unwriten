import { Img } from '../../components/common/Img.jsx';
import { Button } from '../../components/common/controls.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';

export function ImageField({ label, value, onChange, hint, ratio = '3 / 2', allowRemove = true, title }) {
  const { pickImage } = useEditor();
  return (
    <div className="field image-field">
      {label ? <span className="field-label">{label}</span> : null}
      <div className="image-field-row">
        <button
          type="button"
          className="image-field-preview"
          onClick={async () => {
            const id = await pickImage({ title: title || label || 'Choose a photograph' });
            if (id) onChange(id);
          }}
          aria-label={value ? 'Replace photograph' : 'Choose photograph'}
        >
          {value ? <Img mediaId={value} alt="" ratio={ratio} /> : <span className="image-field-empty">Choose</span>}
        </button>
        <div className="image-field-actions">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const id = await pickImage({ title: title || label || 'Choose a photograph' });
              if (id) onChange(id);
            }}
          >
            {value ? 'Replace' : 'Choose'}
          </Button>
          {value && allowRemove ? (
            <Button size="sm" variant="ghost" onClick={() => onChange(null)}>
              Remove
            </Button>
          ) : null}
        </div>
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export default ImageField;
