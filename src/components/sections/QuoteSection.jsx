import { Editable } from '../common/Editable.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';

export function QuoteSection({ section }) {
  const { editing, patchSectionContent } = useEditor();
  const c = section.content;
  return (
    <div className="quote-section">
      <span className="quote-mark" aria-hidden="true">“</span>
      <Editable
        as="blockquote"
        className="quote-text"
        value={c.text}
        onChange={(value) => patchSectionContent(section.id, { text: value }, { mergeKey: `${section.id}:quote` })}
        editing={editing}
        multiline
        placeholder="A sentence worth keeping"
      />
      {c.attribution || editing ? (
        <Editable
          as="p"
          className="quote-attrib"
          value={c.attribution}
          onChange={(value) => patchSectionContent(section.id, { attribution: value }, { mergeKey: `${section.id}:attrib` })}
          editing={editing}
          placeholder="Attribution"
        />
      ) : null}
    </div>
  );
}

export default QuoteSection;
