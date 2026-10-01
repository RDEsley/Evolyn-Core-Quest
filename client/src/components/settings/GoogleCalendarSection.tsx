import { useCallback, useEffect, useRef, useState } from 'react';
import { AlarmClock, CalendarDays, Check, RefreshCw, Unlink, X } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { getErrorMessage } from '@/lib/api-errors';
import {
  googleCalendarApi,
  type GoogleCalendarOption,
  type GoogleCalendarPreferences,
  type GoogleCalendarStatus,
  type GoogleCalendarSuggestion,
} from '@/lib/api/calendar';
import { showGameToast } from '@/lib/game-toast';

function suggestionDate(item: GoogleCalendarSuggestion): string {
  if (item.all_day_date) return new Date(`${item.all_day_date}T12:00:00`).toLocaleDateString('pt-BR');
  if (!item.starts_at) return 'Sem horário';
  return new Date(item.starts_at).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

export function GoogleCalendarSection() {
  const [status, setStatus] = useState<GoogleCalendarStatus | null>(null);
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [suggestions, setSuggestions] = useState<GoogleCalendarSuggestion[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const busyRef = useRef(false);
  const autoSyncAttempted = useRef(false);

  const beginMutation = (key: string) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(key);
    return true;
  };

  const endMutation = () => {
    busyRef.current = false;
    setBusy(null);
  };

  const load = useCallback(async () => {
    try {
      const next = await googleCalendarApi.status();
      setStatus(next);
      if (!next.connected || next.reconnect_required) {
        setCalendars([]);
        setSuggestions([]);
        return;
      }
      try {
        const [calendarOptions, imported] = await Promise.all([
          googleCalendarApi.calendars(),
          googleCalendarApi.suggestions(),
        ]);
        setCalendars(calendarOptions);
        setSuggestions(imported);
      } catch (error) {
        // A revocation can only be discovered when an authenticated Google API call runs.
        setStatus(await googleCalendarApi.status());
        throw error;
      }
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível carregar o Google Agenda.'), { variant: 'error' });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (
      autoSyncAttempted.current ||
      !status?.connected ||
      !status.calendar_id ||
      !status.preferences.auto_sync ||
      status.reconnect_required
    )
      return;
    autoSyncAttempted.current = true;
    void googleCalendarApi
      .syncIfStale()
      .then((result) => {
        if (!result.skipped) void load();
      })
      .catch(() => void load());
  }, [load, status]);

  const connect = async () => {
    if (!beginMutation('connect')) return;
    try {
      const { authorization_url: url } = await googleCalendarApi.connect();
      window.location.assign(url);
    } catch (error) {
      endMutation();
      showGameToast(getErrorMessage(error, 'Não foi possível abrir o Google.'), { variant: 'error' });
    }
  };

  const selectCalendar = async (calendarId: string) => {
    if (!beginMutation('calendar')) return;
    try {
      await googleCalendarApi.select(calendarId);
      await load();
      showGameToast('Agenda escolhida.', { variant: 'success' });
    } catch (error) {
      await load();
      showGameToast(getErrorMessage(error, 'Não foi possível escolher a agenda.'), { variant: 'error' });
    } finally {
      endMutation();
    }
  };

  const sync = async () => {
    if (!beginMutation('sync')) return;
    try {
      await googleCalendarApi.sync();
      await load();
      showGameToast('Google Agenda sincronizado.', { variant: 'success' });
    } catch (error) {
      await load();
      showGameToast(getErrorMessage(error, 'Não foi possível sincronizar agora.'), { variant: 'error' });
    } finally {
      endMutation();
    }
  };

  const setPreference = async (key: keyof GoogleCalendarPreferences, value: boolean) => {
    if (!status || !beginMutation(`preference:${key}`)) return;
    const previous = status;
    const nextPreferences = { ...status.preferences, [key]: value };
    setStatus({ ...status, preferences: nextPreferences });
    try {
      const updated = await googleCalendarApi.preferences(nextPreferences);
      setStatus(updated);
      showGameToast('Preferência de sincronização salva.', {
        variant: 'success',
      });
    } catch (error) {
      setStatus(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível salvar a preferência.'), { variant: 'error' });
    } finally {
      endMutation();
    }
  };

  const disconnect = async () => {
    if (!beginMutation('disconnect')) return;
    try {
      await googleCalendarApi.disconnect();
      setCalendars([]);
      setSuggestions([]);
      await load();
      showGameToast('Google Agenda desconectado.', { variant: 'info' });
    } catch (error) {
      showGameToast(getErrorMessage(error, 'Não foi possível desconectar.'), {
        variant: 'error',
      });
    } finally {
      endMutation();
    }
  };

  const convert = async (item: GoogleCalendarSuggestion, type: 'activity' | 'routine' | 'reminder') => {
    if (!beginMutation(item.id)) return;
    const previous = suggestions;
    setSuggestions((current) => current.filter((entry) => entry.id !== item.id));
    try {
      await googleCalendarApi.convert(item.id, type);
      const labels = {
        activity: 'Atividade criada',
        routine: 'Rotina criada',
        reminder: 'Lembrete criado',
      };
      showGameToast(`${labels[type]} a partir do evento.`, {
        variant: 'success',
      });
    } catch (error) {
      setSuggestions(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível converter o evento.'), { variant: 'error' });
    } finally {
      endMutation();
    }
  };

  const dismiss = async (item: GoogleCalendarSuggestion) => {
    if (!beginMutation(item.id)) return;
    const previous = suggestions;
    setSuggestions((current) => current.filter((entry) => entry.id !== item.id));
    try {
      await googleCalendarApi.dismiss(item.id);
      showGameToast('Sugestão dispensada.', { variant: 'info' });
    } catch (error) {
      setSuggestions(previous);
      showGameToast(getErrorMessage(error, 'Não foi possível dispensar o evento.'), { variant: 'error' });
    } finally {
      endMutation();
    }
  };

  if (!status) {
    return <div className="calendar-integration-skeleton" aria-label="Carregando integração" />;
  }

  if (!status.available) {
    return (
      <div className="calendar-integration calendar-integration--unavailable">
        <CalendarDays size={20} aria-hidden />
        <div>
          <strong>Google Agenda</strong>
          <span>Disponível quando a integração for configurada neste ambiente.</span>
        </div>
      </div>
    );
  }

  if (!status.connected) {
    return (
      <div className="calendar-integration">
        <div className="calendar-integration__intro">
          <span className="calendar-integration__icon">
            <CalendarDays size={20} aria-hidden />
          </span>
          <div>
            <strong>Google Agenda</strong>
            <span>Leve seus planejamentos do Evolyn para a agenda e transforme eventos em sugestões.</span>
          </div>
        </div>
        <GameButton disabled={busy === 'connect'} onClick={() => void connect()}>
          {busy === 'connect' ? 'Abrindo…' : 'Conectar Google Agenda'}
        </GameButton>
      </div>
    );
  }

  return (
    <div className="calendar-integration">
      <div className="calendar-integration__account">
        <span className="calendar-integration__icon is-connected">
          <Check size={17} aria-hidden />
        </span>
        <div>
          <strong>Google Agenda conectado</strong>
          <span>{status.account}</span>
        </div>
      </div>
      {status.reconnect_required ? (
        <div className="calendar-integration__reauthorize" role="alert">
          <strong>Permissão do Google expirada</strong>
          <span>Reconecte sua conta para voltar a sincronizar.</span>
          <GameButton disabled={Boolean(busy)} onClick={() => void connect()}>
            Reconectar
          </GameButton>
        </div>
      ) : null}
      <label className="calendar-integration__select">
        <span>Agenda para sincronizar</span>
        <select
          value={status.calendar_id ?? ''}
          disabled={Boolean(busy) || status.reconnect_required}
          onChange={(event) => void selectCalendar(event.target.value)}
        >
          <option value="" disabled>
            Escolha uma agenda
          </option>
          {calendars.map((calendar) => (
            <option key={calendar.id} value={calendar.id}>
              {calendar.name}
              {calendar.primary ? ' · principal' : ''}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="calendar-integration__preferences" disabled={Boolean(busy) || status.reconnect_required}>
        <legend>Enviar para o Google</legend>
        <p>Somente os tipos escolhidos entram na sua agenda.</p>
        {(
          [
            ['activities', 'Atividades'],
            ['routines', 'Rotinas'],
            ['workout', 'Treino'],
            ['reminders', 'Lembretes'],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <span>{label}</span>
            <input
              type="checkbox"
              checked={status.preferences[key]}
              onChange={(event) => void setPreference(key, event.target.checked)}
            />
          </label>
        ))}
        <div className="calendar-integration__auto-sync">
          <span>
            <strong>Sincronização automática</strong>
            <small>Ao abrir esta área, no máximo uma vez a cada 15 minutos.</small>
          </span>
          <GameSwitch
            checked={status.preferences.auto_sync}
            ariaLabel="Sincronização automática"
            disabled={Boolean(busy) || status.reconnect_required}
            onCheckedChange={(checked) => void setPreference('auto_sync', checked)}
          />
        </div>
      </fieldset>
      <p className="calendar-integration__privacy">
        Eventos importados são apenas sugestões: nunca geram XP ou streak automaticamente. Ao desconectar, eventos já
        enviados permanecem na agenda.
      </p>
      <div className="calendar-integration__actions">
        <GameButton
          disabled={!status.calendar_id || Boolean(busy) || status.reconnect_required}
          onClick={() => void sync()}
        >
          <RefreshCw size={15} className={busy === 'sync' ? 'animate-spin' : ''} aria-hidden />
          {busy === 'sync' ? 'Sincronizando…' : 'Sincronizar agora'}
        </GameButton>
        <button
          type="button"
          className="calendar-integration__disconnect"
          disabled={Boolean(busy)}
          onClick={() => void disconnect()}
        >
          <Unlink size={14} aria-hidden /> Desconectar
        </button>
      </div>
      {status.last_synced_at ? (
        <small className="calendar-integration__last-sync">
          Última sincronização: {new Date(status.last_synced_at).toLocaleString('pt-BR')}
        </small>
      ) : null}
      {suggestions.length > 0 ? (
        <div className="calendar-suggestions">
          <h3>Sugestões da agenda</h3>
          {suggestions.slice(0, 4).map((item) => (
            <article key={item.id} className="calendar-suggestion">
              <div>
                <strong>{item.title}</strong>
                <span>{suggestionDate(item)}</span>
              </div>
              <div className="calendar-suggestion__actions">
                <button type="button" disabled={Boolean(busy)} onClick={() => void convert(item, 'activity')}>
                  Atividade
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void convert(item, 'routine')}>
                  Rotina
                </button>
                <button type="button" disabled={Boolean(busy)} onClick={() => void convert(item, 'reminder')}>
                  <AlarmClock size={13} aria-hidden /> Lembrete
                </button>
                <button
                  type="button"
                  className="calendar-suggestion__dismiss"
                  aria-label={`Dispensar ${item.title}`}
                  disabled={Boolean(busy)}
                  onClick={() => void dismiss(item)}
                >
                  <X size={14} aria-hidden />
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
