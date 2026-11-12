import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { startPlantWateringSound, stopPlantWateringSound } from '@/lib/sounds/engine';
import { WaterHoldButton } from './WaterHoldButton';

vi.mock('@/lib/platform/native-runtime', () => ({
  actionHaptic: vi.fn(),
}));

vi.mock('@/lib/sounds/engine', () => ({
  playPlantWaterLoop: vi.fn(),
  startPlantWateringSound: vi.fn(),
  stopPlantWateringSound: vi.fn(),
}));

describe('WaterHoldButton', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([150, 200, 250, 300, 350, 500])('exibe e registra o copo de %i ml selecionado', async (amountMl) => {
    let frame: FrameRequestCallback | undefined;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frame = callback;
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);

    const onComplete = vi.fn().mockResolvedValue(undefined);
    const onHoldingChange = vi.fn();
    render(
      <WaterHoldButton
        busy={false}
        amountMl={amountMl}
        onComplete={onComplete}
        onHoldingChange={onHoldingChange}
      />,
    );

    const button = screen.getByRole('button', { name: `Segure para regar com ${amountMl} mililitros` });
    expect(button).toHaveTextContent(`${amountMl} ml`);
    expect(button).toHaveTextContent(/segure/i);

    fireEvent.keyDown(button, { key: ' ' });
    act(() => frame?.(1_500));

    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(amountMl));
    expect(onHoldingChange).toHaveBeenCalledWith(false, 1, amountMl);
    expect(startPlantWateringSound).toHaveBeenCalledOnce();
    expect(stopPlantWateringSound).toHaveBeenCalledWith(0);
  });

  it('mantém a dose escolhida quando a opção muda durante o gesto', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);

    const onComplete = vi.fn().mockResolvedValue(undefined);
    const onHoldingChange = vi.fn();
    const props = {
      busy: false,
      amountMl: 150,
      onComplete,
      onHoldingChange,
    };
    const { rerender } = render(<WaterHoldButton {...props} />);
    const button = screen.getByRole('button', { name: 'Segure para regar com 150 mililitros' });

    fireEvent.keyDown(button, { key: ' ' });
    rerender(<WaterHoldButton {...props} amountMl={500} />);

    act(() => frames.shift()?.(750));
    expect(button).toHaveAccessibleName('Segure para regar com 150 mililitros');
    expect(button).toHaveTextContent('75 ml');

    act(() => frames.shift()?.(1_500));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith(150));
    expect(onHoldingChange).toHaveBeenCalledWith(false, 1, 150);
  });
  it('cancels with the dose captured when the hold began and uses the new dose next time', () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    vi.spyOn(performance, 'now').mockReturnValue(0);

    const onComplete = vi.fn().mockResolvedValue(undefined);
    const onHoldingChange = vi.fn();
    const props = { busy: false, amountMl: 350, onComplete, onHoldingChange };
    const { rerender } = render(<WaterHoldButton {...props} />);
    const button = screen.getByRole('button', { name: 'Segure para regar com 350 mililitros' });

    fireEvent.keyDown(button, { key: ' ' });
    rerender(<WaterHoldButton {...props} amountMl={500} />);
    fireEvent.keyUp(button, { key: ' ' });
    expect(onHoldingChange).toHaveBeenLastCalledWith(false, 0, 350);
    expect(startPlantWateringSound).toHaveBeenCalledOnce();
    expect(stopPlantWateringSound).toHaveBeenCalledWith(80);

    fireEvent.keyDown(button, { key: ' ' });
    act(() => frames.at(-1)?.(1_500));
    expect(onHoldingChange).toHaveBeenLastCalledWith(false, 1, 500);
    expect(onComplete).toHaveBeenCalledWith(500);
    expect(startPlantWateringSound).toHaveBeenCalledTimes(2);
    expect(stopPlantWateringSound).toHaveBeenCalledWith(0);
  });
});
