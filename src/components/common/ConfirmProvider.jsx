import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Modal } from './Modal.jsx';
import { Button } from './controls.jsx';

const ConfirmContext = createContext(null);

/**
 * Promise-based destructive-action confirmation.
 *   const confirm = useConfirm();
 *   if (!(await confirm({ title, message, confirmLabel: 'Delete' }))) return;
 */
export function ConfirmProvider({ children }) {
  const [state, setState] = useState(null);
  const resolver = useRef(null);

  const confirm = useCallback((options) => {
    setState({ tone: 'danger', confirmLabel: 'Confirm', cancelLabel: 'Cancel', ...options });
    return new Promise((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const settle = useCallback((value) => {
    resolver.current?.(value);
    resolver.current = null;
    setState(null);
  }, []);

  const value = useMemo(() => ({ confirm }), [confirm]);

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      <Modal
        open={Boolean(state)}
        onClose={() => settle(false)}
        size="small"
        eyebrow={state?.eyebrow || 'Please confirm'}
        title={state?.title || 'Are you sure?'}
        description={state?.message}
        footer={
          <div className="row-end gap-8">
            <Button variant="ghost" onClick={() => settle(false)}>
              {state?.cancelLabel || 'Cancel'}
            </Button>
            <Button variant={state?.tone === 'danger' ? 'danger' : 'primary'} onClick={() => settle(true)} autoFocus>
              {state?.confirmLabel || 'Confirm'}
            </Button>
          </div>
        }
      />
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const context = useContext(ConfirmContext);
  if (!context) throw new Error('useConfirm must be used inside ConfirmProvider');
  return context.confirm;
}
