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

/** Espera fontes e avatar/cosméticos antes de capturar o nó. */
export async function exportShareCardBlob(node: HTMLElement): Promise<Blob> {
  await document.fonts.ready;
  await waitForShareImages(node);
  const blob = await toBlob(node, {
    pixelRatio: 4,
    width: 270,
    height: 480,
    backgroundColor: '#f8fffc',
  });
  if (!blob) throw new Error('Não foi possível gerar a imagem.');
  return blob;
}

/**
 * Legenda em primeira pessoa pro compartilhamento — o card já carrega a marca
 * visualmente, então o texto foca em soar como o próprio jogador comemorando,
 * não como propaganda do app.
 */
export function buildShareMessage(data: ShareCardData): string {
  if (data.kind === 'streak') {
    return `${data.streakAtual} dias mantendo minha sequência no Evolyn.`;
  }
  if (data.kind === 'record') {
    return `Novo recorde pessoal em ${data.exerciseName}: ${data.previousValue} → ${data.newValue}.`;
  }
  const streakSuffix =
    typeof data.streakAtual === 'number' && data.streakAtual > 0
      ? ` (${data.streakAtual} dias seguidos)`
      : '';
  return `Mais um treino concluído: ${data.workoutName}, +${data.xpGained} XP${streakSuffix}.`;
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
