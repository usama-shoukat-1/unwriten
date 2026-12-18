import { useEffect, useRef, useState } from 'react';
import { resolveMediaUrl } from '../../services/mediaUrls.js';
import { useInView } from '../../lib/hooks.js';

/**
 * Lazy, resilient image.
 *  - only resolves the URL when near the viewport (or `priority`)
 *  - shows a calm placeholder instead of a broken-image icon
 *  - supports legacy `url` photographs alongside `mediaId`
 */
export function Img({
  mediaId,
  url,
  alt = '',
  thumb = true,
  priority = false,
  className = '',
  ratio,
  sizes,
  fit = 'cover',
  onClick,
  style,
  ...rest
}) {
  const [ref, inView] = useInView({ rootMargin: '500px 0px', once: true, threshold: 0 });
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mounted = useRef(true);
  const imageRef = useRef(null);
  const shouldLoad = priority || inView;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
    if (!mediaId && !url) {
      setSrc(null);
      return undefined;
    }
    if (!shouldLoad) return undefined;
    if (url) {
      setSrc(url);
      return undefined;
    }
    let alive = true;
    // The media store can still be opening when the first photograph enters the
    // viewport; a miss is retried before the frame is given up on.
    let attempt = 0;
    const attemptResolve = () => {
      resolveMediaUrl(mediaId, { thumb }).then((resolved) => {
        if (!alive || !mounted.current) return;
        if (resolved) {
          setSrc(resolved);
          return;
        }
        attempt += 1;
        if (attempt < 3) window.setTimeout(attemptResolve, attempt * 450);
        else setFailed(true);
      });
    };
    attemptResolve();
    return () => {
      alive = false;
    };
  }, [mediaId, url, shouldLoad, thumb]);

  // A cached image can finish decoding before React attaches onLoad; in that
  // case the element is opaque forever. Check completion whenever src changes.
  useEffect(() => {
    const node = imageRef.current;
    if (node && node.complete && node.naturalWidth > 0) setLoaded(true);
  }, [src]);

  const wrapperStyle = {
    ...(ratio ? { aspectRatio: ratio } : null),
    ...style,
  };

  return (
    <span
      ref={ref}
      className={`img ${loaded ? 'is-loaded' : ''} ${failed || !src ? 'is-pending' : ''} ${className}`}
      style={wrapperStyle}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (event) => (event.key === 'Enter' || event.key === ' ') && onClick(event) : undefined}
    >
      {src && !failed ? (
        <img
          ref={imageRef}
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          sizes={sizes}
          style={{ objectFit: fit }}
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          draggable={false}
          {...rest}
        />
      ) : (
        <span className="img-fallback" aria-hidden="true">
          {failed ? <span className="img-fallback-mark" /> : null}
        </span>
      )}
      {!src && (mediaId || url) ? <span className="img-shimmer" aria-hidden="true" /> : null}
      {alt && !src && failed ? <span className="sr-only">{alt}</span> : null}
    </span>
  );
}

export default Img;
