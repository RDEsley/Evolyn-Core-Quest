import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MyPlantScene } from './MyPlantScene';
import { MyPlantTreeFallback } from './tree3d/MyPlantTreeFallback';

vi.mock('./tree3d/MyPlantWorld', async () => {
  const { useEffect } = await import('react');

  return {
    MyPlantWorld: ({
      growthDay,
      theme,
      quality,
      appearance,
      waterAmountMl,
      animated,
      onCaptureReady,
      onTreeAnchorChange,
      onRendererReady,
    }: {
      growthDay?: number;
      theme: string;
      quality: string;
      appearance?: { leaf_skin_id: string };
      waterAmountMl: number;
      animated: boolean;
      onCaptureReady?: (capture: (() => Promise<string | null>) | null) => void;
      onTreeAnchorChange?: (anchor: { x: number; y: number } | null) => void;
      onRendererReady?: () => void;
    }) => {
      useEffect(() => {
        onCaptureReady?.(async () => 'data:image/png;base64,qa');
        onTreeAnchorChange?.({ x: 120, y: 180 });
        onRendererReady?.();
        return () => {
          onCaptureReady?.(null);
          onTreeAnchorChange?.(null);
        };
      }, [onCaptureReady, onTreeAnchorChange, onRendererReady]);

      return <div data-testid="myplant-world" data-growth-day={growthDay} data-theme={theme} data-quality={quality} data-leaf-skin={appearance?.leaf_skin_id} data-water-amount={waterAmountMl} data-animated={animated} />;
    },
  };
});

describe('MyPlantScene tree integration', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads the 3D world lazily and preserves watering and capture state', async () => {
    const onCaptureReady = vi.fn();
    const onRendererReady = vi.fn();
    const { container } = render(
      <MyPlantScene stage="d7" growthDay={30} seed="qa-plant" theme="summer" appearance={{ tree_skin_id: 'myplant_tree_ancient', ground_skin_id: 'myplant_ground_bloom', leaf_skin_id: 'myplant_leaves_autumn' }} quality="low" className="qa-scene" reaction="idle" waterProgress={0.5} waterAmountMl={200} staticRender onCaptureReady={onCaptureReady} onRendererReady={onRendererReady} />,
    );

    expect(await screen.findByTestId('myplant-world')).toHaveAttribute('data-growth-day', '30');
    expect(screen.getByTestId('myplant-world')).toHaveAttribute('data-water-amount', '200');
    expect(screen.getByTestId('myplant-world')).toHaveAttribute('data-theme', 'summer');
    expect(screen.getByTestId('myplant-world')).toHaveAttribute('data-leaf-skin', 'myplant_leaves_autumn');
    expect(screen.getByTestId('myplant-world')).toHaveAttribute('data-quality', 'low');
    expect(screen.getByTestId('myplant-world')).toHaveAttribute('data-animated', 'false');
    expect(container.querySelector('.myplant-water-progress-label')).not.toBeInTheDocument();
    expect(container.querySelector('.myplant-scene')).toHaveClass('myplant-scene--static');
    expect(container.querySelector('.myplant-scene')).toHaveClass('qa-scene');
    await waitFor(() => expect(container.querySelector('.myplant-scene')).toHaveStyle({
      '--myplant-tree-anchor-x': '120px',
      '--myplant-tree-anchor-y': '180px',
    }));
    await waitFor(() => expect(onCaptureReady).toHaveBeenCalledWith(expect.any(Function)));
    expect(onRendererReady).toHaveBeenCalledOnce();
    expect(container.querySelector('.myplant-tree-fallback')).not.toBeInTheDocument();
  });

  it('provides a compact seedling fallback for day zero', () => {
    const { container } = render(<MyPlantTreeFallback stage="d0" growthDay={0} />);

    expect(container.querySelector('.myplant-tree-fallback')).toBeInTheDocument();
    expect(container.querySelector('.myplant-tree-fallback')).toHaveAttribute('data-growth-day', '0');
    expect(container.querySelector('.myplant-tree-fallback')).toHaveClass('myplant-tree-fallback--seedling');
    expect(container.querySelectorAll('.myplant-tree-fallback__sprout-leaf')).toHaveLength(2);
    expect(container.querySelectorAll('.myplant-tree-fallback__branch')).toHaveLength(0);
  });

  it('pauses outside the viewport, resumes on return and disconnects the observer', async () => {
    let notify!: IntersectionObserverCallback;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { notify = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    try {
      const { unmount } = render(<MyPlantScene stage="d3" growthDay={12} reaction="idle" />);
      const tree = await screen.findByTestId('myplant-world');
      act(() => notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
      expect(tree).toHaveAttribute('data-animated', 'false');
      act(() => notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
      expect(tree).toHaveAttribute('data-animated', 'true');
      unmount();
      expect(disconnect).toHaveBeenCalledOnce();
    } finally { vi.unstubAllGlobals(); }
  });

  it('pauses the tree while the page is hidden', () => {
    const descriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    try {
      const { container } = render(<MyPlantScene stage="d4" growthDay={16} reaction="idle" />);
      expect(container.querySelector('.myplant-scene')).toHaveClass('myplant-scene--paused');
      expect(container.querySelector('.myplant-scene')).toHaveAttribute('data-motion', 'static');
    } finally {
      if (descriptor) Object.defineProperty(document, 'visibilityState', descriptor);
      else Reflect.deleteProperty(document, 'visibilityState');
    }
  });

  it('pauses a covered scene and resumes without remounting or disabling decorative animations', async () => {
    const { container } = render(<div aria-hidden="true"><MyPlantScene stage="d3" growthDay={12} reaction="idle" /></div>);
    const tree = await screen.findByTestId('myplant-world');
    const ancestor = container.firstElementChild!;
    expect(tree).toHaveAttribute('data-animated', 'true');
    act(() => ancestor.setAttribute('inert', ''));
    await waitFor(() => expect(tree).toHaveAttribute('data-animated', 'false'));
    expect(container.querySelector('.myplant-scene')).toHaveClass('myplant-scene--paused');
    act(() => ancestor.removeAttribute('inert'));
    await waitFor(() => expect(tree).toHaveAttribute('data-animated', 'true'));
    expect(screen.getByTestId('myplant-world')).toBe(tree);
    expect(container.querySelector('.myplant-scene')).not.toHaveClass('myplant-scene--paused');
  });

  it('honors the operating system reduced-motion preference', async () => {
    vi.spyOn(window, 'matchMedia').mockReturnValue({
      matches: true,
      media: '(prefers-reduced-motion: reduce)',
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });

    const { container } = render(<MyPlantScene stage="d3" growthDay={12} reaction="idle" />);
    expect(container.querySelector('.myplant-scene')).toHaveAttribute('data-motion', 'static');
    expect(await screen.findByTestId('myplant-world')).toHaveAttribute('data-animated', 'false');
  });
});
