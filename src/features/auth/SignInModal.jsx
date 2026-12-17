import { useState } from 'react';
import { Modal } from '../../components/common/Modal.jsx';
import { Button, Spinner, TextInput } from '../../components/common/controls.jsx';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';

export function SignInModal({ open, onClose }) {
  const { adapter, isCloud, user } = useArchive();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    if (!email || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adapter.auth.signIn(email, password);
      toast.success('Signed in. Edit Mode is available.');
      onClose();
    } catch (err) {
      setError(err.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="small"
      eyebrow="Owner access"
      title="Sign in to edit"
      description={
        isCloud
          ? 'Only the archive owner can edit. Visitors always see the published version.'
          : 'This archive is stored in this browser. Cloud editing becomes available once Supabase is configured.'
      }
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <span className="muted small">{isCloud ? 'Protected by Supabase Auth' : 'Local mode'}</span>
          <div className="row gap-8">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={submit} disabled={busy || !isCloud}>
              {busy ? <Spinner /> : null} Sign in
            </Button>
          </div>
        </div>
      }
    >
      {user ? (
        <div className="stack">
          <p className="small">Signed in as {user.email}.</p>
          <Button
            variant="outline"
            onClick={async () => {
              await adapter.auth.signOut();
              toast.info('Signed out.');
              onClose();
            }}
          >
            Sign out
          </Button>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <TextInput label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" placeholder="you@example.com" />
          <TextInput label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" placeholder="••••••••" />
          {error ? <p className="form-error">{error}</p> : null}
          {!isCloud ? (
            <p className="muted small">
              Sign-in is only used in cloud mode. To enable it, add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to a{' '}
              <code>.env</code> file and follow the setup notes in README.md.
            </p>
          ) : null}
        </form>
      )}
    </Modal>
  );
}

export default SignInModal;
