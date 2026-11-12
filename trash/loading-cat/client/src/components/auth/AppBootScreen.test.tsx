import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppBootScreen } from './AppBootScreen';

const loading = vi.hoisted(() => ({ style: 'evolyn' as 'evolyn' | 'legacy' }));
vi.mock('@/config/system-loading', () => ({
  get SYSTEM_LOADING_STYLE() {
    return loading.style;
  },
}));
vi.mock('@/components/ui/PageLoader', () => ({
  PageLoader: () => (
    <div role="status" aria-label="Carregando Evolyn">
      Nova animação
    </div>
  ),
}));

describe('AppBootScreen', () => {
  beforeEach(() => {
    loading.style = 'evolyn';
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uses the shared page animation without preloading the inactive boot image', () => {
    const image = vi.spyOn(window, 'Image');
    const { container } = render(
      <AppBootScreen
        theme="halloween"
        progress={{ percent: 62, phase: 'profile', status: 'Preparando seus dados' }}
      />,
    );
    expect(screen.getByRole('status', { name: 'Carregando Evolyn' })).toHaveTextContent(
      'Nova animação',
    );
    expect(container.querySelector('.app-boot-screen--evolyn')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(image).not.toHaveBeenCalled();
  });

  it('can restore the previous seasonal boot with real milestone progress', () => {
    loading.style = 'legacy';
    const { container } = render(
      <AppBootScreen
        theme="halloween"
        progress={{ percent: 62, phase: 'profile', status: 'Preparando seus dados' }}
      />,
    );
    expect(screen.getByRole('status', { name: 'Carregando Evolyn' })).toHaveTextContent(
      'Preparando seus dados',
    );
    expect(screen.queryByText('Nova animação')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progresso da inicialização' })).toHaveAttribute(
      'aria-valuenow',
      '62',
    );
    expect(container.querySelector('.app-boot-screen--halloween')).toHaveStyle({
      '--boot-bg-image': "url('/media/boot/evolyn-initialization-halloween.png')",
    });
  });
});
