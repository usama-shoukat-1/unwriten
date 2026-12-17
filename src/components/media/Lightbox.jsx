import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Img } from '../common/Img.jsx';
import { IconButton } from '../common/controls.jsx';
import { useEscape, useLockBody } from '../../lib/hooks.js';
import { formatDate } from '../../lib/format.js';
import { resolveMediaUrl } from '../../services/mediaUrls.js';

/**
 * Fullscreen viewer: keyboard navigation, thumbnails, slideshow, and video
 * playback. Used by albums, memories and journeys.
 */
export function Lightbox({ items = [], index = 0, onIndexChange, onClose, title }) {
  const photos = useMemo(() => items.filter(Boolean), [items]);
  const [current, setCurrent] = useState(Math.min(index, Math.max(0, photos.length - 1)));
  const [slideshow, setSlideshow] = useState(false);
  const [direction, setDirection] = useState(1);
  const [videoUrl, setVideoUrl] = useState(null);
  const dragStart = useRef(null);

  useLockBody(true);
  useEscape(() => onClose?.(), true);

  useEffect(() => {
    setCurrent(Math.min(index, Math.max(0, photos.length - 1)));
  }, [index, photos.length]);

  const go = useCallback(
    (delta) => {
      if (!photos.length) return;
      setDirection(delta);
      const next = (current + delta + photos.length) % photos.length;
      setCurrent(next);
      onIndexChange?.(next);
    },
    [current, photos.length, onIndexChange],
  );

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'ArrowRight') go(1);
      if (event.key === 'ArrowLeft') go(-1);
      if (event.key === ' ') {
        event.preventDefault();
        setSlideshow((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  useEffect(() => {
    if (!slideshow) return undefined;
    const timer = setTimeout(() => go(1), 3600);
    return () => clearTimeout(timer);
  }, [slideshow, current, go]);

  const photo = photos[current];

  useEffect(() => {
    let alive = true;
    setVideoUrl(null);
    if (photo?.kind === 'video' && photo.mediaId) {
      resolveMediaUrl(photo.mediaId).then((url) => alive && setVideoUrl(url));
    }
    return () => {
      alive = false;
    };
  }, [photo?.mediaId, photo?.kind]);

  if (!photo) return null;

  const caption = photo.caption || photo.alt || '';
  const meta = [photo.date ? formatDate(photo.date) : '', photo.location].filter(Boolean).join(' · ');

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={title || 'Photograph viewer'}>
      <div className="lightbox-bar">
        <span>
          {current + 1} / {photos.length}
          {title ? ` — ${title}` : ''}
        </span>
        <div className="lightbox-bar-actions">
          <IconButton
            label={slideshow ? 'Pause slideshow' : 'Start slideshow'}
            onClick={() => setSlideshow((value) => !value)}
          >
            {slideshow ? '❚❚' : '▶'}
          </IconButton>
          <IconButton label="Close viewer" onClick={onClose}>
            ×
          </IconButton>
        </div>
      </div>

      <div
        className="lightbox-stage"
        onTouchStart={(event) => {
          dragStart.current = event.touches[0].clientX;
        }}
        onTouchEnd={(event) => {
          if (dragStart.current === null) return;
          const delta = event.changedTouches[0].clientX - dragStart.current;
          if (Math.abs(delta) > 46) go(delta > 0 ? -1 : 1);
          dragStart.current = null;
        }}
      >
        {photos.length > 1 ? (
          <button type="button" className="lightbox-nav prev" onClick={() => go(-1)} aria-label="Previous photograph">
            ←
          </button>
        ) : null}

        <div className="lightbox-media" key={`${photo.id}-${current}`} style={{ animationDirection: direction > 0 ? 'normal' : 'reverse' }}>
          {photo.kind === 'video' ? (
            videoUrl ? (
              <video src={videoUrl} controls autoPlay playsInline />
            ) : (
              <div className="lightbox-placeholder">Loading video…</div>
            )
          ) : photo.mediaId ? (
            <Img mediaId={photo.mediaId} alt={photo.alt || caption} thumb={false} priority fit="contain" />
          ) : photo.url ? (
            <Img url={photo.url} alt={photo.alt || caption} thumb={false} priority fit="contain" />
          ) : (
            <div className="lightbox-placeholder">This photograph is missing from the archive.</div>
          )}
          {caption || meta ? (
            <figcaption className="lightbox-caption">
              {caption}
              {meta ? <span className="meta">{meta}</span> : null}
            </figcaption>
          ) : null}
        </div>

        {photos.length > 1 ? (
          <button type="button" className="lightbox-nav next" onClick={() => go(1)} aria-label="Next photograph">
            →
          </button>
        ) : null}
      </div>

      {photos.length > 1 ? (
        <div className="lightbox-thumbs">
          {photos.map((item, i) => (
            <button
              key={item.id || i}
              type="button"
              className={i === current ? 'is-active' : ''}
              onClick={() => {
                setCurrent(i);
                onIndexChange?.(i);
              }}
              aria-label={`Photograph ${i + 1}`}
            >
              <Img mediaId={item.mediaId} url={item.url} alt="" thumb priority />
            </button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}

export default Lightbox;
