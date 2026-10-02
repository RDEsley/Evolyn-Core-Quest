import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TrainingPlaylistSheet } from './TrainingPlaylistSheet';
import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';
import { writeBlockedTrainingTrackIds } from './training-track-preferences';

const createdAudio: MockAudio[] = [];
const soundMocks = vi.hoisted(() => ({ playClick: vi.fn() }));
vi.mock('@/lib/sounds', () => soundMocks);
vi.mock('@/components/ui/Modal', () => ({
  Modal: ({ open, children }: { open: boolean; children: React.ReactNode }) => open ? <div role="dialog">{children}</div> : null,
}));

class MockAudio {
  src = '';
  preload = 'none';
  currentTime = 0;
  volume = 1;
  paused = true;
  play = vi.fn(async () => { this.paused = false; });
  pause = vi.fn(() => { this.paused = true; });
  load = vi.fn();

  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }

  constructor() {
    createdAudio.push(this);
  }
}

describe('TrainingPlaylistSheet', () => {
  beforeEach(() => {
    createdAudio.length = 0;
    vi.stubGlobal('Audio', MockAudio);
    localStorage.removeItem('evolyn:training-music-blocked-tracks:v1');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('respects music volume, stops the previous preview and pauses when closed', async () => {
    const onClose = vi.fn();
    render(<TrainingPlaylistSheet open onClose={onClose} soundEnabled musicVolume={0.25} />);
    const audio = createdAudio[0]!;
    const tracks = screen.getAllByRole('button', { name: /^Ouvir / });

    fireEvent.click(tracks[0]!);
    await waitFor(() => expect(audio.play).toHaveBeenCalledOnce());
    expect(audio.volume).toBe(0.25);
    const firstTrack = audio.src;

    fireEvent.click(tracks[1]!);
    await waitFor(() => expect(audio.play).toHaveBeenCalledTimes(2));
    expect(audio.src).not.toBe(firstTrack);
    expect(audio.pause).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(audio.pause).toHaveBeenCalledTimes(3);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('does not offer or play a preview when global sound is muted or volume is zero', () => {
    const muted = render(<TrainingPlaylistSheet open onClose={vi.fn()} soundEnabled={false} musicVolume={0.7} />);
    const mutedPreview = screen.getAllByRole('button', { name: /^Ouvir / })[0]!;
    expect(mutedPreview).toBeDisabled();
    fireEvent.click(mutedPreview);
    expect(createdAudio[0]?.play).not.toHaveBeenCalled();
    muted.unmount();

    createdAudio.length = 0;
    render(<TrainingPlaylistSheet open onClose={vi.fn()} soundEnabled musicVolume={0} />);
    expect(screen.getAllByRole('button', { name: /^Ouvir / })[0]).toBeDisabled();
    expect(createdAudio[0]?.play).not.toHaveBeenCalled();
  });

  it('uses the in-session playback controller without creating a preview player', () => {
    const playback = {
      available: true,
      muted: false,
      playing: true,
      currentTrackId: TRAINING_MUSIC_TRACKS[0]!.id,
      blockedTrackIds: [],
      toggleMute: vi.fn(),
      togglePlayback: vi.fn(),
      next: vi.fn(),
      previous: vi.fn(),
      selectTrack: vi.fn(),
    };
    render(
      <TrainingPlaylistSheet
        open
        onClose={vi.fn()}
        soundEnabled
        musicVolume={0.4}
        playback={playback}
      />,
    );

    expect(createdAudio).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: `Tocar ${TRAINING_MUSIC_TRACKS[1]!.label}` }));
    expect(playback.selectTrack).toHaveBeenCalledWith(TRAINING_MUSIC_TRACKS[1]!.id);
    fireEvent.click(screen.getByRole('button', { name: 'Faixa anterior' }));
    expect(playback.previous).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar música' }));
    expect(playback.togglePlayback).toHaveBeenCalledOnce();
  });

  it('follows the controller block list and allows unblocking when every track is blocked', () => {
    const playback = {
      available: false,
      muted: false,
      playing: false,
      currentTrackId: null,
      blockedTrackIds: TRAINING_MUSIC_TRACKS.map((track) => track.id),
      toggleMute: vi.fn(),
      togglePlayback: vi.fn(),
      next: vi.fn(),
      previous: vi.fn(),
      selectTrack: vi.fn(),
    };
    const first = TRAINING_MUSIC_TRACKS[0]!;
    const { rerender } = render(
      <TrainingPlaylistSheet open onClose={vi.fn()} soundEnabled musicVolume={0.4} playback={playback} />,
    );
    expect(screen.getByRole('button', { name: `Tocar ${first.label}` })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: `Permitir ${first.label} no treino` }));
    expect(JSON.parse(localStorage.getItem('evolyn:training-music-blocked-tracks:v1')!))
      .not.toContain(first.id);

    rerender(
      <TrainingPlaylistSheet
        open onClose={vi.fn()} soundEnabled musicVolume={0.4}
        playback={{ ...playback, available: true, blockedTrackIds: playback.blockedTrackIds.slice(1) }}
      />,
    );
    expect(screen.getByRole('button', { name: `Tocar ${first.label}` })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: `Tocar ${first.label}` }));
    expect(playback.selectTrack).toHaveBeenCalledWith(first.id);
  });

  it('keeps preview block controls in sync with preference changes while open', () => {
    const first = TRAINING_MUSIC_TRACKS[0]!;
    render(<TrainingPlaylistSheet open onClose={vi.fn()} soundEnabled musicVolume={0.4} />);
    expect(screen.getByRole('button', { name: `Bloquear ${first.label} no treino` })).toHaveAttribute('aria-pressed', 'false');

    act(() => { writeBlockedTrainingTrackIds([first.id]); });
    expect(screen.getByRole('button', { name: `Permitir ${first.label} no treino` })).toHaveAttribute('aria-pressed', 'true');

    localStorage.setItem('evolyn:training-music-blocked-tracks:v1', '[]');
    fireEvent(window, new StorageEvent('storage'));
    expect(screen.getByRole('button', { name: `Bloquear ${first.label} no treino` })).toHaveAttribute('aria-pressed', 'false');
  });

  it('ignores a preview play response after another track was chosen or the sheet closed', async () => {
    const onClose = vi.fn();
    render(<TrainingPlaylistSheet open onClose={onClose} soundEnabled musicVolume={0.4} />);
    const audio = createdAudio[0]!;
    const first = TRAINING_MUSIC_TRACKS[0]!;
    const second = TRAINING_MUSIC_TRACKS[1]!;
    let finishFirst!: () => void;
    audio.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishFirst = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: `Ouvir ${first.label}` }));
    fireEvent.click(screen.getByRole('button', { name: `Ouvir ${second.label}` }));
    await screen.findByRole('button', { name: `Pausar ${second.label}` });
    await act(async () => { finishFirst(); });
    expect(screen.getByRole('button', { name: `Pausar ${second.label}` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: `Ouvir ${first.label}` })).toBeInTheDocument();

    let finishAfterClose!: () => void;
    audio.play.mockImplementationOnce(() => new Promise<void>((resolve) => { finishAfterClose = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: `Ouvir ${first.label}` }));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    await act(async () => { finishAfterClose(); });
    expect(audio.paused).toBe(true);
    expect(screen.queryByRole('button', { name: /^Pausar / })).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledOnce();
  });
});
