import { Music, VolumeX } from 'lucide-react';
import { MyPlantGameButton } from './MyPlantGameButton';

interface Props {
  available: boolean;
  muted: boolean;
  globalEnabled: boolean;
  blocked: boolean;
  onToggle: () => void;
}

export function MyPlantMusicButton({ available, muted, globalEnabled, blocked, onToggle }: Props) {
  return (
    <MyPlantGameButton
      variant="emerald"
      icon={muted ? VolumeX : Music}
      onClick={onToggle}
      disabled={!available || !globalEnabled}
      label={!available ? 'Música do MyPlant temporariamente indisponível' : blocked ? 'Iniciar música do MyPlant' : muted ? 'Ativar música do MyPlant' : 'Silenciar música do MyPlant'}
      title={!available ? 'Playlist em revisão de licenças' : !globalEnabled ? 'O áudio geral está desativado nas Configurações' : blocked ? 'Toque para iniciar a música' : undefined}
      className="myplant-music-button"
    />
  );
}
