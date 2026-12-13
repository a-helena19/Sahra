import { useEffect } from 'react';

/** While active, the browser back gesture/button cannot leave the current screen. */
export function useBlockBack(active = true): void {
  useEffect(() => {
    if (!active) return;
    const pin = () => history.pushState({ sahraPin: true }, '', location.href);
    pin();
    window.addEventListener('popstate', pin);
    return () => window.removeEventListener('popstate', pin);
  }, [active]);
}
