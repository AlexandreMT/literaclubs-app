import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { LEAVE_BY_BACK, useLeaveGuard } from '../../data/use-leave-guard';

const { push } = vi.hoisted(() => ({ push: vi.fn<(href: string) => void>() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

beforeEach(() => {
  push.mockReset();
});

afterEach(() => {
  document.body.innerHTML = '';
});

/** A link that, like Next's `<Link>`, navigates on the client: it prevents the browser's own navigation. */
function link(href: string): HTMLAnchorElement {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.addEventListener('click', (event) => event.preventDefault());
  document.body.append(anchor);
  return anchor;
}

function click(element: HTMLElement) {
  fireEvent.click(element);
}

test('leaving the role asks; going to its review does not', () => {
  const { result } = renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  click(link('/admin/roles/moderator/review'));
  expect(result.current.pendingHref).toBeNull();
  click(link('/admin/roles/people'));
  expect(result.current.pendingHref).toBe('/admin/roles/people');
});

test('a role whose ref starts like this one is still another page', () => {
  const { result } = renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  click(link('/admin/roles/moderator_2'));
  expect(result.current.pendingHref).toBe('/admin/roles/moderator_2');
});

test('without a draft nothing is asked', () => {
  const { result } = renderHook(() => useLeaveGuard(false, '/admin/roles/moderator'));
  click(link('/admin/roles/people'));
  expect(result.current.pendingHref).toBeNull();
});

test('a click that opens another tab is not stopped', () => {
  const { result } = renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  fireEvent.click(link('/admin/roles/people'), { metaKey: true });
  expect(result.current.pendingHref).toBeNull();
});

test('"Sair e descartar" goes where the link pointed; "Continuar editando" stays', () => {
  const { result } = renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  click(link('/admin/roles/people?search=ana'));
  act(() => result.current.cancelLeave());
  expect(result.current.pendingHref).toBeNull();
  expect(push).not.toHaveBeenCalled();

  click(link('/admin/roles/people?search=ana'));
  act(() => result.current.confirmLeave());
  expect(push).toHaveBeenCalledWith('/admin/roles/people?search=ana');
  expect(result.current.pendingHref).toBeNull();
});

test('reloading or closing the tab asks the browser to confirm', () => {
  renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
});

test('the back button asks and keeps the page; back from the review to the draft does not', () => {
  window.history.replaceState(null, '', '/admin/roles/moderator');
  const pushState = vi.spyOn(window.history, 'pushState');
  const { result } = renderHook(() => useLeaveGuard(true, '/admin/roles/moderator'));
  expect(pushState).toHaveBeenCalledTimes(1);
  const sentinel: unknown = window.history.state;

  // Back from the review lands on the sentinel entry of the draft: nothing to ask.
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate', { state: sentinel }));
  });
  expect(result.current.pendingHref).toBeNull();

  // Back past the sentinel entry: the guard puts it back and asks.
  act(() => {
    window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
  });
  expect(result.current.pendingHref).toBe(LEAVE_BY_BACK);
  expect(pushState).toHaveBeenCalledTimes(2);
  pushState.mockRestore();
});
