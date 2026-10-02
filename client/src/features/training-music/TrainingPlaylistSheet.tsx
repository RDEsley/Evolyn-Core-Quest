import { Ban, Music, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { playClick } from '@/lib/sounds';
import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';
import type { TrainingMusicPlaybackController } from './useTrainingMusic';
import {
  readBlockedTrainingTrackIds,
  TRAINING_MUSIC_PREFERENCES_EVENT,
  writeBlockedTrainingTrackIds,
} from './training-track-preferences';
import './training-playlist.css';

interface Props {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  musicVolume: number;
  playback?: TrainingMusicPlaybackController;
}

export function TrainingPlaylistSheet({ open, onClose, soundEnabled, musicVolume, playback }: Props) {
  const [blockedIds, setBlockedIds] = useState(readBlockedTrainingTrackIds);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState('');
  const previewAudio = useRef<HTMLAudioElement | null>(null);
  const previewGeneration = useRef(0);
  const currentBlockedIds = playback?.blockedTrackIds ?? blockedIds;

  useEffect(() => {
    if (playback) return undefined;
    const sync = (event: Event) => {
      setBlockedIds(event instanceof CustomEvent
        ? event.detail as string[]
        : readBlockedTrainingTrackIds());
    };
    window.addEventListener(TRAINING_MUSIC_PREFERENCES_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TRAINING_MUSIC_PREFERENCES_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [playback]);

  const close = () => {
    if (!playback) {
      previewGeneration.current += 1;
      previewAudio.current?.pause();
    }
    setPreviewTrackId(null);
    setPreviewError('');
    onClose();
  };

  useEffect(() => {
    if (playback) return undefined;
    const audio = new Audio();
    audio.preload = 'none';
    previewAudio.current = audio;
    return () => {
      previewGeneration.current += 1;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      previewAudio.current = null;
    };
  }, [playback]);

  useEffect(() => {
    if (playback) return;
    const audio = previewAudio.current;
    if (!audio) return;
    if (!open || !soundEnabled || musicVolume <= 0) {
      previewGeneration.current += 1;
      audio.pause();
      setPreviewTrackId(null);
      return;
    }
    audio.volume = Math.max(0, Math.min(1, musicVolume));
  }, [musicVolume, open, playback, soundEnabled]);

  const togglePreview = async (track: (typeof TRAINING_MUSIC_TRACKS)[number]) => {
    if (playback) {
      if (currentBlockedIds.includes(track.id)) return;
      if (playback.currentTrackId === track.id && playback.playing) playback.togglePlayback();
      else playback.selectTrack(track.id);
      return;
    }
    const audio = previewAudio.current;
    if (!audio || !soundEnabled || musicVolume <= 0) return;
    const generation = ++previewGeneration.current;
    setPreviewError('');
    if (previewTrackId === track.id) {
      audio.pause();
      setPreviewTrackId(null);
      return;
    }
    audio.pause();
    audio.src = track.src;
    audio.currentTime = 0;
    try {
      await audio.play();
      if (generation !== previewGeneration.current) return;
      setPreviewTrackId(track.id);
      audio.onended = () => {
        if (generation === previewGeneration.current) setPreviewTrackId(null);
      };
    } catch {
      if (generation !== previewGeneration.current) return;
      setPreviewTrackId(null);
      setPreviewError('Não foi possível tocar esta faixa agora.');
    }
  };

  const toggleBlocked = (trackId: string) => {
    const next = currentBlockedIds.includes(trackId)
      ? currentBlockedIds.filter((id) => id !== trackId)
      : [...currentBlockedIds, trackId];
    setBlockedIds(writeBlockedTrainingTrackIds(next));
  };

  if (!open) return null;

  return (
    <Modal
      open={open}
      onClose={close}
      variant="bare"
      overlayClassName="training-playlist-sheet"
      panelClassName="training-playlist-sheet__panel"
      labelledBy="training-playlist-title"
    >
      <header className="training-playlist-sheet__head">
        <span className="training-playlist-sheet__icon" aria-hidden>
          <Music strokeWidth={2.5} />
        </span>
        <div>
          <p>{playback ? 'Player de treino' : 'Playlist Evolyn'}</p>
          <h2 id="training-playlist-title">Músicas do treino</h2>
          <small>
            {playback
              ? 'Escolha a próxima faixa e bloqueie músicas que não quer ouvir.'
              : 'Ouça uma prévia e bloqueie as faixas que não quer no treino.'}
          </small>
        </div>
        <button type="button" className="training-playlist-sheet__close" onClick={() => { playClick(); close(); }} aria-label="Fechar">
          <X aria-hidden />
        </button>
      </header>

      {playback && (
        <div className="training-playlist-sheet__controls" aria-label="Controles da música">
          <button type="button" onClick={playback.previous} disabled={!soundEnabled || musicVolume <= 0 || !playback.available} aria-label="Faixa anterior">
            <SkipBack size={17} aria-hidden />
          </button>
          <button
            type="button"
            className="is-primary"
            onClick={playback.togglePlayback}
            disabled={!soundEnabled || musicVolume <= 0 || !playback.available}
            aria-label={playback.playing ? 'Pausar música' : 'Tocar música'}
          >
            {playback.playing ? <Pause size={18} aria-hidden /> : <Play size={18} fill="currentColor" aria-hidden />}
          </button>
          <button type="button" onClick={playback.next} disabled={!soundEnabled || musicVolume <= 0 || !playback.available} aria-label="Próxima faixa">
            <SkipForward size={17} aria-hidden />
          </button>
          <button type="button" onClick={playback.toggleMute} disabled={!playback.available || !soundEnabled || musicVolume <= 0} aria-label={playback.muted ? 'Ativar música' : 'Silenciar música'}>
            {playback.muted ? <VolumeX size={17} aria-hidden /> : <Volume2 size={17} aria-hidden />}
          </button>
          <span className="training-playlist-sheet__now-playing" role="status">
            {playback.currentTrackId
              ? `Agora: ${TRAINING_MUSIC_TRACKS.find((track) => track.id === playback.currentTrackId)?.label ?? 'Música do treino'}`
              : 'Nenhuma faixa selecionada'}
          </span>
        </div>
      )}

      {TRAINING_MUSIC_TRACKS.length === 0 ? (
        <p className="training-playlist-sheet__empty">
          A playlist está temporariamente indisponível durante a revisão de licenças.
        </p>
      ) : <ol className="training-playlist-sheet__list">
        {TRAINING_MUSIC_TRACKS.map((track) => {
          const isBlocked = currentBlockedIds.includes(track.id);
          const isCurrent = playback?.currentTrackId === track.id;
          const isPlaying = isCurrent && Boolean(playback?.playing);
          return (
            <li key={track.id} className={`${isBlocked ? 'is-blocked' : ''}${isCurrent ? ' is-current' : ''}`}>
              <span className="training-playlist-sheet__num" aria-hidden>
                {String(track.index).padStart(2, '0')}
              </span>
              <div>
                <strong>{track.label}</strong>
                <small>{isPlaying ? 'Tocando agora' : 'Fundo de treino'}</small>
              </div>
              <button
                type="button"
                className="training-playlist-sheet__track-action"
                onClick={() => void togglePreview(track)}
                disabled={playback
                  ? isBlocked || !soundEnabled || musicVolume <= 0
                  : !soundEnabled || musicVolume <= 0}
                aria-label={playback
                  ? isPlaying ? `Pausar ${track.label}` : `Tocar ${track.label}`
                  : previewTrackId === track.id ? `Pausar ${track.label}` : `Ouvir ${track.label}`}
              >
                {playback
                  ? isPlaying ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />
                  : previewTrackId === track.id ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              </button>
              <button
                type="button"
                className={`training-playlist-sheet__track-action${isBlocked ? ' is-active' : ''}`}
                onClick={() => { playClick(); toggleBlocked(track.id); }}
                aria-pressed={isBlocked}
                aria-label={isBlocked ? `Permitir ${track.label} no treino` : `Bloquear ${track.label} no treino`}
                title={isBlocked ? 'Permitir no treino' : 'Não tocar no treino'}
              >
                <Ban size={17} aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>}
      {previewError ? <p className="training-playlist-sheet__error" role="status">{previewError}</p> : null}
    </Modal>
  );
}
