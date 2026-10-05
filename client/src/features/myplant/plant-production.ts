const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export function formatPlantProductionRate(perDay: number) {
  const divisor = perDay >= 86_400 ? 86_400 : perDay >= 1_440 ? 1_440 : 24;
  return { value: number.format(perDay / divisor), unit: divisor === 86_400 ? '/s' : divisor === 1_440 ? '/min' : '/h' };
}
