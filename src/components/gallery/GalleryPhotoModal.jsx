import { Modal } from '../common/Modal.jsx';
import { Button, TextArea, TextInput } from '../common/controls.jsx';
import { Img } from '../common/Img.jsx';
import { useEditor } from '../../state/EditorProvider.jsx';
import { useConfirm } from '../common/ConfirmProvider.jsx';
import { useToast } from '../../state/ToastProvider.jsx';

/** One photograph of the flat gallery: caption, date, place, alt text. */
export function GalleryPhotoModal({ photo, onClose }) {
  const { update, pickMedia } = useEditor();
  const confirm = useConfirm();
  const toast = useToast();

  const patch = (changes) =>
    update((c) => ({
      ...c,
      gallery: {
        ...(c.gallery || {}),
        photos: (c.gallery?.photos || []).map((item) => (item.id === photo.id ? { ...item, ...changes } : item)),
      },
    }));

  const replace = async () => {
    const picked = await pickMedia({ multiple: false, title: 'Replace this photograph' });
    if (picked?.[0]) {
      patch({ mediaId: picked[0].id });
      toast.info('Photograph replaced. The original file stays in your media library.');
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: 'Remove this photograph from the gallery?',
      message: 'The image file stays in your media library and can be added again.',
      confirmLabel: 'Remove photograph',
    });
    if (!ok) return;
    update((c) => ({
      ...c,
      gallery: { ...(c.gallery || {}), photos: (c.gallery?.photos || []).filter((item) => item.id !== photo.id) },
    }));
    onClose?.();
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="small"
      eyebrow="Gallery"
      title="This photograph"
      footer={
        <div className="row-between" style={{ width: '100%' }}>
          <Button variant="danger" size="sm" onClick={remove}>Remove</Button>
          <Button variant="primary" onClick={onClose}>Done</Button>
        </div>
      }
    >
      <div className="gallery-photo-preview">
        <Img mediaId={photo.mediaId} url={photo.url} alt={photo.alt || photo.caption || ''} />
      </div>
      <div className="form-grid">
        <TextInput label="Caption" value={photo.caption || ''} onChange={(caption) => patch({ caption })} placeholder="The line printed under the photograph" />
        <div className="form-grid-2">
          <TextInput label="Date" type="date" value={(photo.date || '').slice(0, 10)} onChange={(date) => patch({ date })} />
          <TextInput label="Place" value={photo.location || ''} onChange={(location) => patch({ location })} placeholder="Where it was taken" />
        </div>
        <TextArea label="Alt text" rows={2} value={photo.alt || ''} onChange={(alt) => patch({ alt })} placeholder="Describes the photograph for screen readers" />
        <div className="row gap-8">
          <Button size="sm" variant="outline" onClick={replace}>Replace photograph</Button>
          {photo.width && photo.height ? <span className="muted tiny">{photo.width} × {photo.height}</span> : null}
        </div>
      </div>
    </Modal>
  );
}

export default GalleryPhotoModal;
