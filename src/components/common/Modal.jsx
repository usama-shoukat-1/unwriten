import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useEscape, useLockBody } from '../../lib/hooks.js';

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  description,
  children,
  footer,
  size = 'medium',
  className = '',
  hideClose = false,
  closeOnBackdrop = true,
  labelledBy,
}) {
  const ref = useRef(null);
  useLockBody(open);
  useEscape(() => open && onClose?.(), open);

  useEffect(() => {
    if (!open) return;
    const node = ref.current;
    if (!node) return;
    const focusable = node.querySelector('[autofocus], input, textarea, select, button');
    if (focusable) {
      window.setTimeout(() => focusable.focus?.({ preventScroll: true }), 60);
    }
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={`modal-layer modal-${size} ${className}`}
      role="presentation"
      onMouseDown={(event) => {
        if (!closeOnBackdrop) return;
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="modal-panel" role="dialog" aria-modal="true" aria-label={title || 'Dialog'} aria-labelledby={labelledBy} ref={ref}>
        {(title || eyebrow) && (
          <header className="modal-head">
            <div>
              {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
              {title ? <h2 className="modal-title">{title}</h2> : null}
              {description ? <p className="modal-desc">{description}</p> : null}
            </div>
            {!hideClose ? (
              <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close dialog">
                <span aria-hidden="true">×</span>
              </button>
            ) : null}
          </header>
        )}
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

export default Modal;
