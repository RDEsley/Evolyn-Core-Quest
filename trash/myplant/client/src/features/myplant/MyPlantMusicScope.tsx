import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useMyPlantMusic } from './useMyPlantMusic';
import { MyPlantMusicContext } from './MyPlantMusicContext';

/**
 * Mantém a trilha de fundo do MyPlant ativa em todas as rotas `/myplant/*`
 * e desliga ao sair do escopo.
 */
export function MyPlantMusicScope({ children }: { children?: React.ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  const onMyPlant = location.pathname === '/myplant' || location.pathname.startsWith('/myplant/');
  const globalSound = (user?.preferencias?.som_habilitado ?? true) && onMyPlant;
  const musicVolume = user?.preferencias?.music_volume ?? user?.preferencias?.sfx_volume ?? 0.7;
  const music = useMyPlantMusic(globalSound, musicVolume);

  useEffect(() => {
    document.documentElement.classList.toggle('myplant-route-active', onMyPlant);
    return () => document.documentElement.classList.remove('myplant-route-active');
  }, [onMyPlant]);

  return (
    <MyPlantMusicContext.Provider value={music}>
      {children ?? <Outlet />}
    </MyPlantMusicContext.Provider>
  );
}
