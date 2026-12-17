import { useCallback, useRef, useState } from 'react';
import { useArchive } from '../../state/ArchiveProvider.jsx';
import { MAX_UPLOAD_BYTES } from '../../services/media.js';

/**
 * Sequential upload queue with per-file progress.
 * Sequential (rather than parallel) keeps memory bounded on phones and gives
 * honest progress for large batches.
 */
export function useMediaUpload() {
  const { adapter } = useArchive();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef(false);

  const reset = useCallback(() => setItems([]), []);
  const cancel = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const patch = (key, changes) => setItems((list) => list.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  const upload = useCallback(
    async (fileList) => {
      const files = [...(fileList || [])];
      if (!files.length) return [];
      cancelRef.current = false;
      const queued = files.map((file) => ({
        key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        size: file.size,
        file,
        status: 'queued',
        progress: 0,
        error: null,
      }));
      setItems((list) => [...list, ...queued]);
      setBusy(true);
      const records = [];
      const failures = [];

      for (const item of queued) {
        if (cancelRef.current) {
          patch(item.key, { status: 'cancelled' });
          continue;
        }
        if (item.size > MAX_UPLOAD_BYTES) {
          patch(item.key, { status: 'error', error: 'Larger than 40 MB' });
          failures.push({ name: item.name, error: 'Larger than 40 MB' });
          continue;
        }
        patch(item.key, { status: 'uploading', progress: 0.05 });
        try {
          const record = await adapter.ingestMedia(item.file, {
            onProgress: (value) => patch(item.key, { progress: Math.max(0.05, Math.min(0.98, value)) }),
          });
          records.push(record);
          patch(item.key, { status: 'done', progress: 1, record });
        } catch (error) {
          patch(item.key, { status: 'error', error: error.message || 'Upload failed' });
          failures.push({ name: item.name, error: error.message });
        }
      }
      setBusy(false);
      return { records, failures };
    },
    [adapter],
  );

  return { items, busy, upload, reset, cancel };
}
