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
  const [ref, inView] = useInView({ rootMargin: '400px 0px', once: true });
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const mounted = useRef(true);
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
    resolveMediaUrl(mediaId, { thumb }).then((resolved) => {
      if (!alive || !mounted.current) return;
      if (resolved) setSrc(resolved);
      else setFailed(true);
    });
    return () => {
      alive = false;
    };
  }, [mediaId, url, shouldLoad, thumb]);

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
