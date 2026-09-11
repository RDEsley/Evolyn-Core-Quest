import { Outlet } from 'react-router-dom';
import { AppProvider } from '@/context/AppContext';
import { GlobalEffectsHost } from '@/components/effects/GlobalEffectsHost';
import { HomeCelebrationHost } from '@/components/dashboard/HomeCelebrationHost';

export function AppDataProvider() {
  return (
    <AppProvider>
      <GlobalEffectsHost />
      <HomeCelebrationHost />
      <Outlet />
    </AppProvider>
  );
}
