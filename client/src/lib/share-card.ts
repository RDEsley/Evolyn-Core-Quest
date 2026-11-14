import { toBlob } from 'html-to-image';
import type { ShareCardData } from '@/components/share/ShareCard';

async function waitForShareImages(node: HTMLElement): Promise<void> {
  await Promise.all(
    Array.from(node.querySelectorAll('img')).map(async (image) => {
      if (!image.complete) {
        await new Promise<void>((resolve) => {
          image.addEventListener('load', () => resolve(), { once: true });
          image.addEventListener('error', () => resolve(), { once: true });
        });
      }
      await image.decode?.().catch(() => undefined);
    }),
  );
}

interface ExportElementOptions {
  pixelRatio?: number;
  width?: number;
  height?: number;
  backgroundColor?: string;
}

/** Captura qualquer composição visual depois que fontes e imagens terminam de carregar. */
export async function exportElementBlob(
  node: HTMLElement,
  options: ExportElementOptions = {},
): Promise<Blob> {
  await document.fonts.ready;
  await waitForShareImages(node);
  const bounds = node.getBoundingClientRect();
  const blob = await toBlob(node, {
    pixelRatio: options.pixelRatio ?? 2,
    width: options.width ?? Math.round(bounds.width),
    height: options.height ?? Math.round(bounds.height),
    backgroundColor: options.backgroundColor,
    cacheBust: true,
  });
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  return blob;
}

/** Espera fontes e avatar/cosméticos antes de capturar o nó. */
export async function exportShareCardBlob(node: HTMLElement): Promise<Blob> {
  return exportElementBlob(node, {
    pixelRatio: 4,
    width: 270,
    height: 480,
    backgroundColor: '#2d3166',
  });
}

/**
 * Legenda em primeira pessoa pro compartilhamento — o card já carrega a marca
 * visualmente, então o texto soa como a pessoa comemorando. O link no fim abre
 * o convite com a prévia do pet dela.
 */
export function buildShareMessage(data: ShareCardData, inviteUrl?: string): string {
  const link = inviteUrl ? `\nBora evoluir junto? ${inviteUrl}` : '';
  if (data.kind === 'streak') {
    return `${data.streakAtual} ${data.streakAtual === 1 ? 'semana seguida' : 'semanas seguidas'} no Evolyn.${link}`;
  }
  if (data.kind === 'record') {
    return `Novo recorde pessoal em ${data.exerciseName}: ${data.previousValue} → ${data.newValue}.${link}`;
  }
  const streakSuffix =
    typeof data.streakAtual === 'number' && data.streakAtual > 0
      ? ` (${data.streakAtual} ${data.streakAtual === 1 ? 'semana seguida' : 'semanas seguidas'})`
      : '';
  return `Treino concluído: ${data.workoutName}, +${data.xpGained} XP${streakSuffix}.${link}`;
}

/** Compartilha via Web Share API (com arquivo) quando disponível; senão baixa o PNG. */
export async function shareOrDownloadImage(
  blob: Blob,
  filename: string,
  text?: string,
): Promise<void> {
  const file = new File([blob], filename, { type: 'image/png' });

  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Evolyn', text });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // navigator.share falhou por outro motivo — cai pro download abaixo.
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
