/**
 * Loja do Evolyn: troca de Folhas douradas por Folhas e pacotes pagos com dinheiro.
 * Pacotes pagos ainda não têm cobrança: a vitrine existe, a compra responde
 * "em breve" até um provedor de pagamento ser configurado no servidor.
 */

export interface GoldenExchangeOffer {
  id: string;
  golden: number;
  leaves: number;
  /** Rótulo de vantagem, quando o pacote rende mais por dourada. */
  bonus?: string;
}

/** 1 Folha dourada vale 100 Folhas; pacotes maiores rendem um pouco mais. */
export const GOLDEN_EXCHANGE_OFFERS: readonly GoldenExchangeOffer[] = [
  { id: 'troca_5', golden: 5, leaves: 500 },
  { id: 'troca_25', golden: 25, leaves: 2750, bonus: '+10%' },
  { id: 'troca_80', golden: 80, leaves: 9600, bonus: '+20%' },
];

export type PaidPackCurrency = 'leaves' | 'golden';

export interface PaidPack {
  id: string;
  currency: PaidPackCurrency;
  amount: number;
  /** Preço em centavos de real. */
  price_cents: number;
  nome: string;
  destaque?: string;
}

export const PAID_PACKS: readonly PaidPack[] = [
  { id: 'folhas_p', currency: 'leaves', amount: 2000, price_cents: 490, nome: 'Punhado de Folhas' },
  { id: 'folhas_m', currency: 'leaves', amount: 6500, price_cents: 1490, nome: 'Cesto de Folhas', destaque: 'Mais vendido' },
  { id: 'folhas_g', currency: 'leaves', amount: 15000, price_cents: 2990, nome: 'Árvore de Folhas' },
  { id: 'folhas_xg', currency: 'leaves', amount: 40000, price_cents: 6990, nome: 'Bosque de Folhas' },
  { id: 'folhas_xxg', currency: 'leaves', amount: 90000, price_cents: 13990, nome: 'Floresta de Folhas' },
  { id: 'folhas_max', currency: 'leaves', amount: 200000, price_cents: 27990, nome: 'Reino das Folhas', destaque: 'Melhor valor' },
  { id: 'douradas_p', currency: 'golden', amount: 30, price_cents: 990, nome: 'Bolsa dourada' },
  { id: 'douradas_m', currency: 'golden', amount: 90, price_cents: 2490, nome: 'Baú dourado', destaque: 'Mais vendido' },
  { id: 'douradas_g', currency: 'golden', amount: 220, price_cents: 4990, nome: 'Tesouro dourado' },
  { id: 'douradas_xg', currency: 'golden', amount: 500, price_cents: 9990, nome: 'Cofre dourado' },
  { id: 'douradas_xxg', currency: 'golden', amount: 1200, price_cents: 19990, nome: 'Montanha dourada' },
  { id: 'douradas_max', currency: 'golden', amount: 3000, price_cents: 44990, nome: 'Império dourado', destaque: 'Melhor valor' },
];

export function formatBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
