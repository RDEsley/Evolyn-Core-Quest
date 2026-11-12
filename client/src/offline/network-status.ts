/**
 * Estado da conexão visto pelo app.
 *
 * `navigator.onLine` sozinho mente (Wi-Fi sem internet, servidor fora). Por isso o
 * estado também segue o resultado real das requisições: uma falha de rede marca
 * offline; qualquer resposta do servidor marca online.
 */

export type NetworkState = 'online' | 'offline';

type Listener = (state: NetworkState) => void;

const listeners = new Set<Listener>();
let state: NetworkState =
  typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'online';

function publish(next: NetworkState) {
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener(state));
}

export function getNetworkState(): NetworkState {
  return state;
}

export function subscribeNetworkState(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Chamado pelo cliente HTTP depois de cada requisição. */
export function reportRequestOutcome(outcome: 'reached-server' | 'network-failure'): void {
  publish(outcome === 'reached-server' ? 'online' : 'offline');
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => publish('online'));
  window.addEventListener('offline', () => publish('offline'));
}
