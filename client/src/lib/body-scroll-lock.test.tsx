import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquireBodyScrollLock } from './body-scroll-lock';
import { AppSurface } from '@/components/ui/AppSurface';
import { Modal } from '@/components/ui/Modal';

afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.removeProperty('overflow'); });
describe('shared overlay scroll ownership', () => {
  it('releases out of order and restores the original style and priority only once', () => {
    document.body.style.setProperty('overflow', 'auto', 'important');
    // jsdom drops priority on the overflow shorthand; verify its restoration through CSSOM calls.
    vi.spyOn(document.body.style, 'getPropertyPriority').mockReturnValueOnce('important');
    const setProperty = vi.spyOn(document.body.style, 'setProperty');
    const parent = acquireBodyScrollLock();
    const child = acquireBodyScrollLock();
    parent(); parent();
    expect(document.body.style.overflow).toBe('hidden');
    child();
    expect(document.body.style.overflow).toBe('auto');
    expect(setProperty).toHaveBeenLastCalledWith('overflow', 'auto', 'important');
  });
  it.each([true, false])('restores scrolling after deleting an activity with surface + confirmation (parent closes first=%s)', (parentFirst) => {
    const onClose = vi.fn();
    function Layers({ surface, modal }: { surface: boolean; modal: boolean }) {
      return <StrictMode><div className="game-app"><main>Activities</main></div>
        <AppSurface open={surface} onClose={onClose} labelledBy="activity-detail-title"><h2 id="activity-detail-title">Activity</h2></AppSurface>
        <Modal open={modal} onClose={onClose}><button type="button">Delete</button></Modal>
      </StrictMode>;
    }
    const view = render(<Layers surface modal={false} />);
    view.rerender(<Layers surface modal />);
    expect(document.body.style.overflow).toBe('hidden');
    act(() => view.rerender(<Layers surface={!parentFirst} modal={parentFirst} />));
    expect(document.body.style.overflow).toBe('hidden');
    view.rerender(<Layers surface={false} modal={false} />);
    expect(document.body.style.overflow).toBe('');
    expect(document.querySelector('main')?.inert).not.toBe(true);
    view.unmount();
    render(<main>Next page</main>);
    expect(document.body.style.overflow).toBe('');
  });
});
