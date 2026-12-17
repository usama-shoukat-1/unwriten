import { Modal } from '../../components/common/Modal.jsx';
import { AlbumManager } from '../gallery/AlbumManager.jsx';
import { MemoryManager } from '../memories/MemoryManager.jsx';
import { ThoughtManager } from '../thoughts/ThoughtManager.jsx';
import { GoalManager } from '../goals/GoalManager.jsx';
import { ChapterManager } from '../journey/ChapterManager.jsx';

const TITLES = {
  albums: { eyebrow: 'Gallery', title: 'Albums & photographs' },
  memories: { eyebrow: 'Archive', title: 'Memories' },
  thoughts: { eyebrow: 'Archive', title: 'Thoughts & writing' },
  goals: { eyebrow: 'Archive', title: 'Someday' },
  chapters: { eyebrow: 'Archive', title: 'Journey chapters' },
};

export function ManagerModal({ kind, onClose }) {
  const meta = TITLES[kind] || { eyebrow: 'Archive', title: 'Manage' };
  return (
    <Modal open onClose={onClose} size="large" eyebrow={meta.eyebrow} title={meta.title} className="manager-modal">
      {kind === 'albums' ? <AlbumManager /> : null}
      {kind === 'memories' ? <MemoryManager /> : null}
      {kind === 'thoughts' ? <ThoughtManager /> : null}
      {kind === 'goals' ? <GoalManager /> : null}
      {kind === 'chapters' ? <ChapterManager /> : null}
    </Modal>
  );
}

export default ManagerModal;
