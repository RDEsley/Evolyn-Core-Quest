import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { setCurrentPet } from '@/lib/pet-store';
import { resolveNativeLargeIconPath } from './notification-native';

afterEach(() => vi.restoreAllMocks());

describe('ícone grande dos avisos', () => {
  it('no Android usa o recurso drawable do pet (o plugin não lê arquivos)', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    setCurrentPet('violinista');
    expect(resolveNativeLargeIconPath()).toBe('pet_violinista');
  });

  it('na web e no iOS continua a imagem pública', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    setCurrentPet('luminho');
    expect(resolveNativeLargeIconPath()).toBe('/media/pets/luminho-192.png');
  });
});
