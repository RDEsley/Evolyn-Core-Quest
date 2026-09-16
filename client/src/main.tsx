import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './perf-mobile.css';
import './styles/root-fatal.css';
import App from './App.tsx';
import { RootErrorBoundary } from '@/components/routing/RootErrorBoundary';
import { clearDeliveredSystemNotifications } from '@/lib/platform/delivered-notifications';
import { initializeNativeRuntime } from '@/lib/platform/native-runtime';
import { registerServiceWorker } from '@/lib/platform/web-push';

function BootApp() {
  const [resetKey, setResetKey] = useState(0);
  return (
    <RootErrorBoundary key={resetKey} onReset={() => setResetKey((value) => value + 1)}>
      <StrictMode>
        <App />
      </StrictMode>
    </RootErrorBoundary>
  );
}

function bootstrap() {
  const root = document.getElementById('root');
  if (!root) throw new Error('root element missing');
  createRoot(root).render(<BootApp />);
  document.documentElement.dataset.evolynReactMounted = '1';
  window.dispatchEvent(new Event('evolyn:react-mounted'));

  // Integrações recuperáveis nunca atrasam o primeiro mount/paint do React.
  void initializeNativeRuntime().catch((error) => {
    console.error('Falha ao inicializar integrações nativas:', error);
  });
  void registerServiceWorker().catch((error) => {
    console.error('Falha ao registrar o service worker:', error);
  });
  void clearDeliveredSystemNotifications();
}

bootstrap();
