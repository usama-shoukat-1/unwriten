import { useCallback, useEffect, useState } from 'react';

/**
 * Tiny hash router: works on any static host (GitHub Pages included) with no
 * server rewrite rules, and never produces a 404 on refresh.
 */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  return {
    segments,
    path: `/${segments.join('/')}`,
    query: new URLSearchParams(queryPart || ''),
  };
}

export function navigate(to, { replace = false } = {}) {
  const target = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (window.location.hash === target) {
    // Already here: behave like "home" — return to the top of the page.
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (replace) {
    const url = `${window.location.pathname}${window.location.search}${target}`;
    window.history.replaceState(null, '', url);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = target;
  }
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function Link({ to, children, className, onClick, ...rest }) {
  const href = `#${to.startsWith('/') ? to : `/${to}`}`;
  const handle = useCallback(
    (event) => {
      onClick?.(event);
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      navigate(to);
    },
    [onClick, to],
  );
  return (
    <a href={href} className={className} onClick={handle} {...rest}>
      {children}
    </a>
  );
}
