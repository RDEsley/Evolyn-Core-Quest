import type { ReactNode } from 'react';
import type { PetId } from '@shared/pets';
import type { BrotoMood, PetAccessory, PetScene } from '../pet-moods';
import type { ArtIds, Palette } from './parts';

/**
 * Um pet é montado em camadas. Animado, cada camada vira um `<svg>` próprio e o movimento
 * acontece no elemento HTML (transform/opacity), que o navegador anima sem repintar o desenho.
 * Estático (listas, imagens geradas, "reduzir movimento"), as camadas viram um único `<svg>`.
 *
 * - `back`: atrás do pet e parada em relação a ele (sombra, fundo do terrário);
 * - `char`: o pet em si; respira e reage junto;
 * - `front`: na frente do pet (vaso, vidro, o que ele segura);
 * - `fx`: efeitos em volta (Zz, notas, brilhos).
 */
export type LayerGroup = 'back' | 'char' | 'front' | 'fx';

export interface PetLayer {
  key: string;
  group: LayerGroup;
  /** Nome da animação da camada (classe `broto__layer--<anim>`). */
  anim?: string;
  /** Ponto de giro/escala, em coordenadas do desenho (120×132). */
  origin?: readonly [number, number];
  /** Camada envolta por uma "pose" que muda suave com o estado (folhas caídas quando triste). */
  pose?: string;
  /** Na frente, mas parada quando o pet pula ou se mexe (vaso, vidro do terrário). */
  fixed?: boolean;
  render: (ids: ArtIds) => ReactNode;
}

/** Tocando violino: parado, frase curta ou apresentação. */
export type PetPlay = 'off' | 'soft' | 'vivace';

export interface PetArtContext {
  pet: PetId;
  mood: BrotoMood;
  accessory: PetAccessory;
  scene?: PetScene;
  blink: boolean;
  gaze: number;
  play: PetPlay;
}

export interface PetBuild {
  palette: Palette;
  layers: PetLayer[];
  /** Altura do "chão" do pet (em unidades do desenho): base do pulo e da respiração. */
  ground: number;
}
