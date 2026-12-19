import { Modal } from '../../components/common/Modal.jsx';
import { GalleryManager } from '../gallery/GalleryManager.jsx';
import { AlbumManager } from '../albums/AlbumManager.jsx';
import { ThoughtManager } from '../thoughts/ThoughtManager.jsx';
import { GoalManager } from '../goals/GoalManager.jsx';
import { ChapterManager } from '../journey/ChapterManager.jsx';

const TITLES = {
  gallery: { eyebrow: 'Gallery', title: 'Photographs' },
  albums: { eyebrow: 'Memories', title: 'Albums' },
  thoughts: { eyebrow: 'Archive', title: 'Thoughts & writing' },
  goals: { eyebrow: 'Archive', title: 'Someday' },
  chapters: { eyebrow: 'Archive', title: 'Journey chapters' },
};

export function ManagerModal({ kind, onClose }) {
  const meta = TITLES[kind] || { eyebrow: 'Archive', title: 'Manage' };
  return (
    <Modal open onClose={onClose} size="large" eyebrow={meta.eyebrow} title={meta.title} className="manager-modal">
      {kind === 'gallery' ? <GalleryManager /> : null}
      {kind === 'albums' ? <AlbumManager /> : null}
      {kind === 'thoughts' ? <ThoughtManager /> : null}
      {kind === 'goals' ? <GoalManager /> : null}
      {kind === 'chapters' ? <ChapterManager /> : null}
    </Modal>
  );
}

export default ManagerModal;
