import { Ban, Music, Pause, Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { playClick } from '@/lib/sounds';
import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';
import {
  readBlockedTrainingTrackIds,
  writeBlockedTrainingTrackIds,
} from './training-track-preferences';
import './training-playlist.css';

interface Props {
  open: boolean;
  onClose: () => void;
  soundEnabled: boolean;
  musicVolume: number;
}

export function TrainingPlaylistSheet({ open, onClose, soundEnabled, musicVolume }: Props) {
  const [blockedIds, setBlockedIds] = useState(readBlockedTrainingTrackIds);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState('');
  const previewAudio = useRef<HTMLAudioElement | null>(null);

  const close = () => {
    previewAudio.current?.pause();
    setPreviewTrackId(null);
    onClose();
  };

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'none';
    previewAudio.current = audio;
    return () => {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      previewAudio.current = null;
    };
  }, []);

  useEffect(() => {
    const audio = previewAudio.current;
    if (!audio) return;
    if (!open || !soundEnabled || musicVolume <= 0) {
      audio.pause();
      setPreviewTrackId(null);
      return;
    }
    audio.volume = Math.max(0, Math.min(1, musicVolume));
  }, [musicVolume, open, soundEnabled]);

  const togglePreview = async (track: (typeof TRAINING_MUSIC_TRACKS)[number]) => {
    const audio = previewAudio.current;
    if (!audio || !soundEnabled || musicVolume <= 0) return;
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
      setPreviewTrackId(track.id);
      audio.onended = () => setPreviewTrackId(null);
    } catch {
      setPreviewTrackId(null);
      setPreviewError('Não foi possível tocar esta faixa agora.');
    }
  };

  const toggleBlocked = (trackId: string) => {
    const next = blockedIds.includes(trackId)
      ? blockedIds.filter((id) => id !== trackId)
      : [...blockedIds, trackId];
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
            <p>Playlist Evolyn</p>
            <h2 id="training-playlist-title">Músicas do treino</h2>
            <small>Ouça uma prévia e bloqueie as faixas que não quer no treino.</small>
          </div>
          <button type="button" className="training-playlist-sheet__close" onClick={() => { playClick(); close(); }} aria-label="Fechar">
            <X aria-hidden />
          </button>
        </header>

        {TRAINING_MUSIC_TRACKS.length === 0 ? (
          <p className="training-playlist-sheet__empty">
            A playlist está temporariamente indisponível durante a revisão de licenças.
          </p>
        ) : <ol className="training-playlist-sheet__list">
          {TRAINING_MUSIC_TRACKS.map((track) => (
            <li key={track.id} className={blockedIds.includes(track.id) ? 'is-blocked' : ''}>
              <span className="training-playlist-sheet__num" aria-hidden>
                {String(track.index).padStart(2, '0')}
              </span>
              <div>
                <strong>{track.label}</strong>
                <small>Fundo de treino</small>
              </div>
              <button
                type="button"
                className="training-playlist-sheet__track-action"
                onClick={() => void togglePreview(track)}
                disabled={!soundEnabled || musicVolume <= 0}
                aria-label={previewTrackId === track.id ? `Pausar ${track.label}` : `Ouvir ${track.label}`}
              >
                {previewTrackId === track.id ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
              </button>
              <button
                type="button"
                className={`training-playlist-sheet__track-action${blockedIds.includes(track.id) ? ' is-active' : ''}`}
                onClick={() => { playClick(); toggleBlocked(track.id); }}
                aria-pressed={blockedIds.includes(track.id)}
                aria-label={blockedIds.includes(track.id) ? `Permitir ${track.label} no treino` : `Bloquear ${track.label} no treino`}
                title={blockedIds.includes(track.id) ? 'Permitir no treino' : 'Não tocar no treino'}
              >
                <Ban size={17} aria-hidden />
              </button>
            </li>
          ))}
        </ol>}
        {previewError ? <p className="training-playlist-sheet__error" role="status">{previewError}</p> : null}
    </Modal>
  );
}
