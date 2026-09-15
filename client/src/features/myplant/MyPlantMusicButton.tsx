import { Music, VolumeX } from 'lucide-react';

interface Props {
  muted: boolean;
  globalEnabled: boolean;
  blocked: boolean;
  onToggle: () => void;
}

export function MyPlantMusicButton({ muted, globalEnabled, blocked, onToggle }: Props) {
  return (
    <button
      type="button"
      className="myplant-music-button"
      onClick={onToggle}
      disabled={!globalEnabled}
      aria-label={blocked ? 'Iniciar música do MyPlant' : muted ? 'Ativar música do MyPlant' : 'Silenciar música do MyPlant'}
      title={!globalEnabled ? 'O áudio geral está desativado nas Configurações' : blocked ? 'Toque para iniciar a música' : undefined}
    >
      <span className="myplant-music-button__glow" aria-hidden />
      {muted ? <VolumeX aria-hidden /> : <Music aria-hidden />}
    </button>
  );
}
