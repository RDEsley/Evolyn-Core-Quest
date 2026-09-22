import {
  matchImportedItemsToFoods,
  parseNutritionPlanText,
  type ParsedNutritionPlan,
} from '../../../shared/nutrition/plan-import.js';
import { Foods } from '../repositories/nutrition-repository.js';

async function extractPdfText(buffer: Buffer): Promise<string> {
  const mod = await import('pdf-parse');
  const pdfParse =
    (mod as { default?: (buf: Buffer) => Promise<{ text: string }> }).default ??
    (mod as unknown as (buf: Buffer) => Promise<{ text: string }>);
  const result = await pdfParse(buffer);
  return String(result?.text ?? '');
}

export async function parseNutritionImport(input: {
  userId: string;
  text?: string;
  pdf_base64?: string;
}): Promise<ParsedNutritionPlan> {
  let source: ParsedNutritionPlan['source'];
  let raw: string;

  if (typeof input.text === 'string' && input.text.trim()) {
    raw = input.text;
    source = 'txt';
  } else if (typeof input.pdf_base64 === 'string' && input.pdf_base64.trim()) {
    source = 'pdf';
    const cleaned = input.pdf_base64.replace(/^data:application\/pdf;base64,/, '');
    const buffer = Buffer.from(cleaned, 'base64');
    if (buffer.length > 4_000_000) {
      return {
        source,
        scanned: false,
        message: 'Arquivo muito grande. Use um PDF menor ou um TXT.',
        meals: [],
        raw_excerpt: '',
      };
    }
    try {
      raw = await extractPdfText(buffer);
    } catch {
      return {
        source,
        scanned: true,
        message:
          'Não foi possível extrair texto deste PDF. PDFs escaneados não têm OCR nesta versão — envie um PDF selecionável ou TXT.',
        meals: [],
        raw_excerpt: '',
      };
    }
  } else {
    return {
      source: 'text',
      scanned: false,
      message: 'Envie um texto ou PDF selecionável.',
      meals: [],
      raw_excerpt: '',
    };
  }

  const parsed = parseNutritionPlanText(raw, source);
  if (parsed.scanned || parsed.meals.length === 0) return parsed;

  // Importação precisa enxergar o catálogo inteiro para não transformar um
  // alimento válido em "não mapeado" só porque ficou fora de uma página curta.
  const catalog = await Foods.search(input.userId, '', 2000);
  return matchImportedItemsToFoods(
    parsed,
    catalog.map((food) => ({ name: food.name, name_fold: food.name_fold })),
  );
}
