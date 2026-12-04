'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

/** `pendingHref` while the back button is the way out: the page it leads to is not known. */
export const LEAVE_BY_BACK = 'history:back';

/** The history entry the guard adds on top of the page, marked with the path it guards. */
const SENTINEL_KEY = '__leaveGuard';

export type LeaveGuard = { pendingHref: string | null; confirmLeave(): void; cancelLeave(): void };

/**
 * Asks before leaving a page with unsaved work: reloading or closing the tab (the browser's own prompt),
 * clicking a link that goes outside `stayWithin` (the page itself and its subpaths, so going to the review
 * does not ask) and the back button (a sentinel history entry is pushed, and put back while it asks).
 */
export function useLeaveGuard(enabled: boolean, stayWithin: string): LeaveGuard {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    leaving.current = false;

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (leaving.current) return;
      event.preventDefault();
      // Older browsers show the prompt only when `returnValue` is set.
      event.returnValue = '';
    };

    // Capture on the document runs before Next's `<Link>` handler, so the client navigation never starts.
    const onClick = (event: MouseEvent) => {
      if (leaving.current) return;
      const href = leavingHrefOf(event, stayWithin);
      if (href === null) return;
      event.preventDefault();
      event.stopPropagation();
      setPendingHref(href);
    };

    const pushSentinel = () => window.history.pushState({ [SENTINEL_KEY]: stayWithin }, '');
    if (!isSentinel(window.history.state, stayWithin)) pushSentinel();

    const onPopState = (event: PopStateEvent) => {
      if (leaving.current || isSentinel(event.state, stayWithin)) return;
      // Back already took the browser elsewhere (several entries at once): too late to ask.
      if (!isWithin(window.location.pathname, stayWithin)) return;
      pushSentinel();
      setPendingHref(LEAVE_BY_BACK);
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('popstate', onPopState);
    };
  }, [enabled, stayWithin]);

  const confirmLeave = useCallback(() => {
    if (pendingHref === null) return;
    leaving.current = true;
    setPendingHref(null);
    if (pendingHref === LEAVE_BY_BACK) {
      // Past the sentinel and the page's own entry, to where the person was before.
      window.history.go(-2);
    } else if (pendingHref.startsWith('/')) {
      router.push(pendingHref);
    } else {
      window.location.assign(pendingHref);
    }
  }, [pendingHref, router]);

  const cancelLeave = useCallback(() => setPendingHref(null), []);

  return { pendingHref, confirmLeave, cancelLeave };
}

/** The address a click would leave for, or `null` when it stays, opens elsewhere or is not a plain click. */
function leavingHrefOf(event: MouseEvent, stayWithin: string): string | null {
  if (event.defaultPrevented || event.button !== 0) return null;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
  if (!(anchor instanceof HTMLAnchorElement)) return null;
  if (anchor.hasAttribute('download') || (anchor.target && anchor.target !== '_self')) return null;

  const url = new URL(anchor.href, window.location.href);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.origin !== window.location.origin) return url.href;
  if (isWithin(url.pathname, stayWithin)) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

function isWithin(pathname: string, stayWithin: string): boolean {
  return pathname === stayWithin || pathname.startsWith(`${stayWithin}/`);
}

function isSentinel(state: unknown, stayWithin: string): boolean {
  return typeof state === 'object' && state !== null && SENTINEL_KEY in state && state[SENTINEL_KEY] === stayWithin;
}
