/** Nomes em português por slug — fonte única para exibição na interface. */
export const EXERCISE_NOME_PT: Record<string, string> = {
  crunch: 'Abdominal curto',
  'reverse-crunch': 'Abdominal reverso',
  'bicycle-crunch': 'Abdominal bicicleta',
  'mountain-climbers': 'Escalador',
  'leg-raises': 'Elevação de pernas',
  plank: 'Prancha',
  'heel-touches': 'Toque nos calcanhares',
  'dead-bug': 'Inseto morto',
  'hollow-hold': 'Posição oca',
  'scissor-kicks': 'Tesoura abdominal',
  'jackknife-sit-up': 'Abdominal canivete',
  'windshield-wipers': 'Limpador de para-brisa',
  burpee: 'Burpee',
  'plank-jacks': 'Prancha com polichinelo',
  'v-hold': 'Posição em V',
  'russian-twist': 'Rotação russa',
  'flutter-kicks': 'Chutes alternados',
  'toe-touches': 'Toque nos pés',
  'sit-up': 'Abdominal completo',
  'side-plank': 'Prancha lateral',
  'bear-crawl': 'Caminhada do urso',
  'spiderman-plank': 'Prancha Homem-Aranha',
  'hanging-knee-raise': 'Elevação de joelhos na barra',
  'stability-ball-crunch': 'Abdominal na bola',
  'thread-the-needle': 'Passar a agulha',
  'dragon-flag': 'Bandeira do dragão',
  'l-sit': 'Posição em L',
  'ab-wheel': 'Rolinho abdominal',
  'ab-wheel-knees': 'Rolinho — joelhos',
  'ab-wheel-standing': 'Rolinho — em pé',
  'pull-up': 'Barra fixa — pronada',
  'chin-up': 'Barra fixa — supinada',
  'scapular-pull-up': 'Barra fixa — escapular',
  'dead-hang': 'Suspensão isométrica',
  'copenhagen-plank': 'Prancha de Copenhagen',
  'push-up': 'Flexão',
  'knee-push-up': 'Flexão com joelhos no chão',
  'incline-push-up': 'Flexão inclinada',
  'decline-push-up': 'Flexão declinada',
  'wide-push-up': 'Flexão aberta',
  'close-grip-push-up': 'Flexão fechada',
  'diamond-push-up': 'Flexão diamante',
  'pseudo-planche-push-up': 'Flexão pseudo planche',
  'scapular-push-up': 'Flexão escapular',
  'wide-scapular-push-up': 'Flexão escapular aberta',
  'bodyweight-squat': 'Agachamento livre',
  'sumo-squat': 'Agachamento sumô',
  lunge: 'Afundo',
  'reverse-lunge': 'Afundo reverso',
  'glute-bridge': 'Ponte de glúteos',
  'single-leg-glute-bridge': 'Ponte de glúteos unilateral',
  'calf-raise': 'Elevação de panturrilha',
  'wall-sit': 'Cadeirinha na parede',
  'squat-jump': 'Agachamento com salto',
  'chair-dips': 'Mergulho na cadeira',
  'pike-push-up': 'Flexão pike',
  superman: 'Superman',
  'bird-dog': 'Perdigueiro',
  'knee-tucks': 'Joelhos ao peito sentado',
  'cross-crunch': 'Abdominal cruzado',
  'frog-crunch': 'Abdominal sapo',
  'reverse-crunch-hip-lift': 'Abdominal reverso com elevação de quadril',
  'v-ups': 'Abdominal em V',
  'sprinter-sit-up': 'Abdominal velocista',
  'plank-knee-to-elbow': 'Prancha com joelho ao cotovelo',
  'plank-hip-dips': 'Prancha com rotação de quadril',
  'cross-body-mountain-climbers': 'Escalador cruzado',
  'standing-cross-crunch': 'Abdominal cruzado em pé',
};

export function resolveExerciseNomePt(exercise: {
  slug?: string;
  nome_pt?: string;
}): string | undefined {
  if (exercise.nome_pt?.trim()) return exercise.nome_pt.trim();
  if (exercise.slug) return EXERCISE_NOME_PT[exercise.slug];
  return undefined;
}

/** A interface prioriza português; o nome inglês permanece no catálogo e nos aliases. */
export function formatExerciseName(exercise: {
  nome: string;
  slug?: string;
  nome_pt?: string;
}): string {
  const pt = resolveExerciseNomePt(exercise);
  return pt ?? exercise.nome;
}
