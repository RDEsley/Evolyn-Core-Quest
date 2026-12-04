import { useEffect, useState } from 'react';
import { nowMinutesSaoPaulo } from '@/features/routine/routine-store';

const BEDTIME_MINUTES = 22 * 60;

/** Depois das 22h (horário de Brasília) o pet do Início fica com sono, na hora, sem recarregar. */
export function useBedtime(): boolean {
  const [bedtime, setBedtime] = useState(() => nowMinutesSaoPaulo() >= BEDTIME_MINUTES);
  useEffect(() => {
    const check = () => setBedtime(nowMinutesSaoPaulo() >= BEDTIME_MINUTES);
    const timer = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return bedtime;
}
