import { Capacitor } from '@capacitor/core';

const PRODUCTION_URL = 'https://evolyn-core-quest.vercel.app';

/** Endereço público do app. No app nativo a origem é local (capacitor://), então usa o site. */
export function publicAppUrl(): string {
  const configured = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (Capacitor.isNativePlatform() || typeof window === 'undefined') return PRODUCTION_URL;
  return window.location.origin;
}

/** Link de convite/perfil com prévia (nome, nível e o pet da pessoa) ao colar no WhatsApp e afins. */
export function profileShareUrl(userId: string): string {
  return `${publicAppUrl()}/u/${userId}`;
}
