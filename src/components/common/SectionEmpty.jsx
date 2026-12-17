/**
 * Designed empty state for a section with nothing in it yet.
 *
 * Deliberately compact: copy on the left, a quiet arrangement of ghost frames
 * on the right, and — in Edit Mode — one real action that opens the matching
 * manager. It should feel like a page waiting to be written, not like an error.
 */
export function SectionEmpty({ eyebrow, title, message, action = null, hint = null }) {
  return (
    <div className="empty-plate">
      <div className="empty-plate-copy">
        <span className="empty-plate-eyebrow">
          {eyebrow}
          <span className="empty-plate-dot" aria-hidden="true" />
          <span className="empty-plate-state">waiting</span>
        </span>
        <p className="empty-plate-title">{title}</p>
        <p className="empty-plate-text">{message}</p>
        {action ? (
          <div className="empty-plate-action" onClick={(event) => event.stopPropagation()}>
            {action}
          </div>
        ) : null}
        {hint ? <p className="empty-plate-hint">{hint}</p> : null}
      </div>
      <div className="empty-plate-art" aria-hidden="true">
        <span className="ghost-frame ghost-frame-1" />
        <span className="ghost-frame ghost-frame-2" />
        <span className="ghost-frame ghost-frame-3" />
        <span className="ghost-line ghost-line-1" />
        <span className="ghost-line ghost-line-2" />
      </div>
    </div>
  );
}

export default SectionEmpty;
