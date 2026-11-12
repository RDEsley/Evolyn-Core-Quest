import { PageLoader } from '@/components/ui/PageLoader';

/** Abertura do app: o mesmo Broto dos carregamentos de página, sem reiniciar entre etapas. */
export function AppBootScreen() {
  return (
    <div className="app-boot-screen app-boot-screen--evolyn ev ev-bg">
      <PageLoader priority="boot" />
    </div>
  );
}
