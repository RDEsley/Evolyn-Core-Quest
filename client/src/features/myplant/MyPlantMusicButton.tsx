import { Music, VolumeX } from 'lucide-react';

interface Props {
  available: boolean;
  muted: boolean;
  globalEnabled: boolean;
  blocked: boolean;
  onToggle: () => void;
}

export function MyPlantMusicButton({ available, muted, globalEnabled, blocked, onToggle }: Props) {
  return (
    <button
      type="button"
      className="myplant-music-button"
      onClick={onToggle}
      disabled={!available || !globalEnabled}
      aria-label={!available ? 'Música do MyPlant temporariamente indisponível' : blocked ? 'Iniciar música do MyPlant' : muted ? 'Ativar música do MyPlant' : 'Silenciar música do MyPlant'}
      title={!available ? 'Playlist em revisão de licenças' : !globalEnabled ? 'O áudio geral está desativado nas Configurações' : blocked ? 'Toque para iniciar a música' : undefined}
    >
      <span className="myplant-music-button__glow" aria-hidden />
      {muted ? <VolumeX aria-hidden /> : <Music aria-hidden />}
    </button>
  );
}
