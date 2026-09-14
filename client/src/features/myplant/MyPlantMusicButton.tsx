import { Music2, VolumeX } from 'lucide-react';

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
      aria-label={muted ? 'Ativar música do MyPlant' : 'Silenciar música do MyPlant'}
      title={!globalEnabled ? 'O áudio geral está desativado nas Configurações' : blocked ? 'Toque para iniciar a música' : undefined}
    >
      {muted ? <VolumeX size={19} aria-hidden /> : <Music2 size={19} aria-hidden />}
    </button>
  );
}
