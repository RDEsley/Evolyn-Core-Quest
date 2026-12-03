import { getSupabase } from '../db.js';
import { User } from '../domain/User.js';
import { sanitizeUser } from '../utils/sanitize-user.js';
import { ACHIEVEMENT_BY_ID } from '../data/achievements.js';
import {
  equippedPetId,
  ownedPetIds,
  PET_BY_ID,
  PETS,
  isPetId,
  petUnlockKey,
  type PetDefinition,
  type PetId,
} from '../../../shared/pets.js';
import { formatBRL, GOLDEN_EXCHANGE_OFFERS, PAID_PACKS } from '../../../shared/economy/store.js';

function httpError(status: number, message: string) {
  return Object.assign(new Error(message), { status });
}

type StoreUser = NonNullable<Awaited<ReturnType<typeof User.findById>>>;

function unlockLabel(pet: PetDefinition): string {
  switch (pet.unlock.tipo) {
    case 'gratis':
      return 'Grátis';
    case 'folhas':
      return `${pet.unlock.preco.toLocaleString('pt-BR')} Folhas`;
    case 'douradas':
      return `${pet.unlock.preco} Folhas douradas`;
    case 'conquista': {
      const achievement = ACHIEVEMENT_BY_ID[pet.unlock.conquista_id];
      return achievement ? `Conquista: ${achievement.titulo}` : 'Conquista especial';
    }
    case 'dinheiro':
      return pet.unlock.caixa
        ? `${formatBRL(pet.unlock.price_cents)} ou sorte nos presentes`
        : formatBRL(pet.unlock.price_cents);
  }
}

export function buildPetsResponse(user: StoreUser) {
  const desbloqueados = user.cosmeticos?.desbloqueados;
  const conquistas = user.gamificacao?.conquistas;
  const owned = ownedPetIds({ desbloqueados, conquistas });
  return {
    equipped: equippedPetId({ pet_equipado: user.cosmeticos?.pet_equipado, desbloqueados, conquistas }),
    chosen: Boolean(user.cosmeticos?.pet_equipado),
    leaves: Number(user.cosmeticos?.moedas ?? 0),
    golden: Number(user.gems ?? 0),
    items: PETS.map((pet) => ({
      ...pet,
      owned: owned.has(pet.id),
      unlock_label: unlockLabel(pet),
    })),
  };
}

export async function listPets(userId: string) {
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  return buildPetsResponse(user);
}

export async function equipPet(userId: string, petId: unknown) {
  if (!isPetId(petId)) throw httpError(400, 'Pet inválido.');
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  const owned = ownedPetIds({ desbloqueados: user.cosmeticos?.desbloqueados, conquistas: user.gamificacao?.conquistas });
  if (!owned.has(petId)) throw httpError(403, 'Desbloqueie este pet antes de escolher.');
  user.cosmeticos.pet_equipado = petId;
  await user.save();
  return { ...buildPetsResponse(user), user: sanitizeUser(user) };
}

export async function buyPet(userId: string, petId: unknown) {
  if (!isPetId(petId)) throw httpError(400, 'Pet inválido.');
  const pet = PET_BY_ID[petId as PetId];
  if (pet.unlock.tipo === 'dinheiro') throw httpError(503, 'Compras com dinheiro chegam em breve.');
  if (pet.unlock.tipo !== 'folhas' && pet.unlock.tipo !== 'douradas') {
    throw httpError(400, 'Este pet não está à venda.');
  }
  const { data, error } = await getSupabase().rpc('purchase_pet_atomic', {
    p_user_id: userId,
    p_unlock_key: petUnlockKey(pet.id),
    p_currency: pet.unlock.tipo === 'folhas' ? 'leaves' : 'golden',
    p_price: pet.unlock.preco,
  });
  if (error) throw error;
  const result = data as { status: string };
  if (result.status === 'insufficient') {
    throw httpError(409, pet.unlock.tipo === 'folhas' ? 'Folhas insuficientes.' : 'Folhas douradas insuficientes.');
  }
  if (result.status === 'profile_missing') throw httpError(404, 'Usuário não encontrado.');
  // Comprou: já vira o pet da pessoa.
  return equipPet(userId, pet.id);
}

export async function exchangeGolden(userId: string, offerId: unknown) {
  const offer = GOLDEN_EXCHANGE_OFFERS.find((item) => item.id === offerId);
  if (!offer) throw httpError(400, 'Oferta inválida.');
  const { data, error } = await getSupabase().rpc('exchange_golden_leaves_atomic', {
    p_user_id: userId,
    p_golden: offer.golden,
    p_leaves: offer.leaves,
  });
  if (error) throw error;
  const result = data as { status: string; leaves?: number; golden?: number };
  if (result.status === 'insufficient') throw httpError(409, 'Folhas douradas insuficientes.');
  if (result.status === 'profile_missing') throw httpError(404, 'Usuário não encontrado.');
  const user = await User.findById(userId);
  if (!user) throw httpError(404, 'Usuário não encontrado.');
  return { offer, user: sanitizeUser(user) };
}

/** Pacotes pagos: só a vitrine. A cobrança depende de um provedor ainda não configurado. */
export function listPaidPacks() {
  return { packs: PAID_PACKS, payments_enabled: paymentsEnabled() };
}

export function paymentsEnabled(): boolean {
  return process.env.STORE_PAYMENTS_PROVIDER?.trim() ? true : false;
}

export function startCheckout(packId: unknown) {
  const pack = PAID_PACKS.find((item) => item.id === packId);
  const paidPet = PETS.find((pet) => petUnlockKey(pet.id) === packId && pet.unlock.tipo === 'dinheiro');
  if (!pack && !paidPet) throw httpError(400, 'Pacote inválido.');
  // Nunca credita sem pagamento confirmado pelo provedor (webhook). Até lá, "em breve".
  throw httpError(503, 'Compras com dinheiro chegam em breve.');
}
