import { createContext, useContext } from 'react';

export type MyPlantMusicApi = {
  available: boolean;
  muted: boolean;
  locallyMuted: boolean;
  blocked: boolean;
  toggle: () => void;
};

export const MyPlantMusicContext = createContext<MyPlantMusicApi | null>(null);

export function useMyPlantMusicContext(): MyPlantMusicApi {
  const value = useContext(MyPlantMusicContext);
  if (!value) {
    return {
      available: false,
      muted: true,
      locallyMuted: true,
      blocked: false,
      toggle: () => undefined,
    };
  }
  return value;
}
