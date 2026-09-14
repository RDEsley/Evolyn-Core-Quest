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

async function bootstrap() {
  try {
    // Crítico para nativo; SW é best-effort mas rápido e não depende de Notification API.
    await initializeNativeRuntime();
    await registerServiceWorker();
  } catch (error) {
    console.error('Falha ao inicializar integrações nativas:', error);
  }
  const root = document.getElementById('root');
  if (!root) throw new Error('root element missing');
  createRoot(root).render(<BootApp />);
  document.documentElement.dataset.evolynReactMounted = '1';
  window.dispatchEvent(new Event('evolyn:react-mounted'));
  // Auxiliar: nunca bloquear o mount se getNotifications() travar.
  void clearDeliveredSystemNotifications();
}

void bootstrap();
