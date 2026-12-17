import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Reveal-on-scroll. Falls back to visible when IntersectionObserver is absent. */
export function useInView({ threshold = 0.15, rootMargin = '0px 0px -8% 0px', once = true } = {}) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setInView(true);
            if (once) observer.unobserve(entry.target);
          } else if (!once) {
            setInView(false);
          }
        }
      },
      { threshold, rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold, rootMargin, once]);
  return [ref, inView];
}

export function useLockBody(locked) {
  useEffect(() => {
    if (!locked) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [locked]);
}

export function useEscape(handler, active = true) {
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') handler(event);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handler, active]);
}

export function useMediaQuery(query) {
  const [matches, setMatches] = useState(() => (typeof window !== 'undefined' ? window.matchMedia(query).matches : false));
  useEffect(() => {
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);
  return matches;
}

export function usePrefersReducedMotion() {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/**
 * Drag-and-drop list reordering using native HTML5 events.
 * Returns helpers to spread on each row and on the drag handle.
 */
export function useSortable({ items, onReorder, getId = (item) => item.id }) {
  const [dragId, setDragId] = useState(null);
  const [overId, setOverId] = useState(null);
  const ids = useMemo(() => items.map(getId), [items, getId]);

  const move = useCallback(
    (fromId, toId) => {
      if (!fromId || !toId || fromId === toId) return;
      const from = ids.indexOf(fromId);
      const to = ids.indexOf(toId);
      if (from < 0 || to < 0) return;
      const next = [...items];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      onReorder(next);
    },
    [ids, items, onReorder],
  );

  const handleProps = (id) => ({
    draggable: true,
    onDragStart: (event) => {
      setDragId(id);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', String(id));
    },
    onDragEnd: () => {
      setDragId(null);
      setOverId(null);
    },
  });

  const rowProps = (id) => ({
    onDragOver: (event) => {
      if (!dragId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      if (overId !== id) setOverId(id);
    },
    onDrop: (event) => {
      event.preventDefault();
      const source = event.dataTransfer.getData('text/plain') || dragId;
      move(source, id);
      setDragId(null);
      setOverId(null);
    },
  });


  return { dragId, overId, handleProps, rowProps, move };
}

/**
 * Subtle parallax. Returns a ref to attach to the layer that should drift.
 * Disabled entirely for reduced-motion users and when motion is off.
 */
export function useParallax(strength = 0.08, enabled = true) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled) {
      if (node) node.style.transform = '';
      return undefined;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const rect = node.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > window.innerHeight + 200) return;
      const offset = (rect.top + rect.height / 2 - window.innerHeight / 2) * -strength;
      node.style.transform = `translate3d(0, ${offset.toFixed(2)}px, 0) scale(1.06)`;
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      node.style.transform = '';
    };
  }, [strength, enabled]);
  return ref;
}

/** Media query aware breakpoint helper used by layouts. */
export function useBreakpoint() {
  const isMobile = useMediaQuery('(max-width: 640px)');
  const isTablet = useMediaQuery('(max-width: 1024px)');
  return { isMobile, isTablet, isDesktop: !isTablet };
}
