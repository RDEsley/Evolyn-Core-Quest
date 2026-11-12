import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { blocksFromTemplate, normalizeRoutineBlock, ROUTINE_TEMPLATES } from '../../shared/routine/index.js';

describe('modelos de rotina do onboarding', () => {
  it('gera blocos válidos com ícone e tipo sugeridos pelo nome', () => {
    for (const template of ROUTINE_TEMPLATES) {
      const blocks = blocksFromTemplate(template.id, randomUUID);
      expect(blocks).toHaveLength(template.blocks.length);
      for (const block of blocks) expect(normalizeRoutineBlock(block).ok).toBe(true);
    }
    const work = blocksFromTemplate('trabalho', randomUUID);
    expect(work.find((b) => b.title === 'Trabalho')).toMatchObject({ kind: 'notice', icon: 'briefcase' });
    expect(work.find((b) => b.title === 'Treino')).toMatchObject({ kind: 'task', icon: 'dumbbell' });
  });

  it('em branco não cria nada', () => {
    expect(blocksFromTemplate('em_branco', randomUUID)).toEqual([]);
  });
});
