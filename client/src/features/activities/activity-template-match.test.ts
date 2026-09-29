import { describe, expect, it } from 'vitest';
import { matchActivityTemplate, suggestActivityTemplates } from '@shared/activities/template-match';
import { activityCreateTemplates } from '@shared/activities/templates';

describe('activity template catalog', () => {
  it('keeps every create template id unique and returns the requested domains', () => {
    const templates = activityCreateTemplates();
    const ids = templates.map((template) => template.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining([
      'tpl_trabalho',
      'tpl_limpeza',
      'tpl_autocuidado',
      'tpl_sono',
      'tpl_acordar',
      'tpl_oracao',
      'tpl_instrumento',
    ]));
  });

  it('matches normalized exact aliases deterministically', () => {
    expect(matchActivityTemplate('Tocar violão').template?.id).toBe('tpl_instrumento');
    expect(matchActivityTemplate('PREPARAR PARA DORMIR').template?.id).toBe('tpl_sono');
    expect(matchActivityTemplate('trabalhar').template?.id).toBe('tpl_trabalho');
  });

  it('leaves weak or unrelated text without a confident suggestion', () => {
    expect(matchActivityTemplate('marcar consulta oftalmológica').confidence).toBe('none');
    expect(suggestActivityTemplates('zz', 3)).toEqual([]);
  });
});
