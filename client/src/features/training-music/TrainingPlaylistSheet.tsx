import { Music, X } from 'lucide-react';
import { TRAINING_MUSIC_TRACKS } from './training-music-tracks';
import './training-playlist.css';

interface Props {
  open: boolean;
  onClose: () => void;
}

export function TrainingPlaylistSheet({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div className="training-playlist-sheet" role="dialog" aria-modal="true" aria-labelledby="training-playlist-title">
      <button type="button" className="training-playlist-sheet__backdrop" aria-label="Fechar playlist" onClick={onClose} />
      <div className="training-playlist-sheet__panel">
        <header className="training-playlist-sheet__head">
          <span className="training-playlist-sheet__icon" aria-hidden>
            <Music strokeWidth={2.5} />
          </span>
          <div>
            <p>Playlist Evolyn</p>
            <h2 id="training-playlist-title">Músicas do treino</h2>
            <small>Tocam durante o treino. No player, use 🎵 para ligar — vêm mutadas por padrão.</small>
          </div>
          <button type="button" className="training-playlist-sheet__close" onClick={onClose} aria-label="Fechar">
            <X aria-hidden />
          </button>
        </header>

        {TRAINING_MUSIC_TRACKS.length === 0 ? (
          <p className="training-playlist-sheet__empty">
            A playlist está temporariamente indisponível durante a revisão de licenças.
          </p>
        ) : <ol className="training-playlist-sheet__list">
          {TRAINING_MUSIC_TRACKS.map((track) => (
            <li key={track.id}>
              <span className="training-playlist-sheet__num" aria-hidden>
                {String(track.index).padStart(2, '0')}
              </span>
              <div>
                <strong>{track.label}</strong>
                <small>Fundo de treino</small>
              </div>
              <span className="training-playlist-sheet__note" aria-hidden>
                🎵
              </span>
            </li>
          ))}
        </ol>}
      </div>
    </div>
  );
}
