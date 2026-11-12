export type BootProgressPhase =
  | 'app_init'
  | 'auth'
  | 'profile'
  | 'almost'
  | 'ready'
  | 'error';

export interface BootProgressInput {
  /** AuthProvider ainda hidratando sessão. */
  authLoading: boolean;
  isAuthenticated: boolean;
  /** AppDataProvider concluiu hydrate essencial (só importa se autenticado). */
  dataReady: boolean;
  /** Gate saiu do bloqueio e está no fade de saída. */
  exiting?: boolean;
  /** Erro fatal de bootstrap (shell recovery / falha explícita). */
  hasError?: boolean;
}

export interface BootProgressState {
  percent: number;
  phase: BootProgressPhase;
  status: string;
}

const STATUS: Record<BootProgressPhase, string> = {
  app_init: 'Preparando seu Evolyn…',
  auth: 'Carregando seu progresso…',
  profile: 'Sincronizando suas preferências…',
  almost: 'Quase tudo pronto…',
  ready: 'Tudo pronto!',
  error: 'Não foi possível terminar a inicialização.',
};

/**
 * Progresso híbrido só com milestones reais do boot.
 * Enquanto `blocking`, nunca chega a 100 — evita fake complete.
 */
export function resolveBootProgress(input: BootProgressInput): BootProgressState {
  if (input.hasError) {
    return { percent: 42, phase: 'error', status: STATUS.error };
  }

  const authDone = !input.authLoading;
  const accountReady = !input.isAuthenticated || input.dataReady;
  const fullyReady = authDone && accountReady;

  if (input.exiting || fullyReady) {
    return { percent: 100, phase: 'ready', status: STATUS.ready };
  }

  if (!authDone) {
    return { percent: 28, phase: 'auth', status: STATUS.auth };
  }

  if (input.isAuthenticated && !input.dataReady) {
    return { percent: 62, phase: 'profile', status: STATUS.profile };
  }

  return { percent: 88, phase: 'almost', status: STATUS.almost };
}

/** Suaviza saltos de UI sem inventar progresso além do alvo real. */
export function approachBootPercent(current: number, target: number, step = 8): number {
  if (target <= current) return Math.min(100, Math.max(0, target));
  return Math.min(100, Math.min(target, current + Math.max(1, step)));
}
