import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PetPager } from './PetPager';

describe('PetPager', () => {
  it('divide os pets em páginas de 3 fileiras (9 no celular) com navegação', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}` }));
    render(<PetPager items={items} label="Pets" renderItem={(item) => <span>{item.id}</span>} />);
    const pages = screen.getAllByRole('list');
    expect(pages).toHaveLength(3);
    expect(pages[0]!.children).toHaveLength(9);
    expect(pages[2]!.children).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Página 1 de 3' })).toHaveAttribute('aria-current', 'true');
  });

  it('sem página extra não mostra a navegação', () => {
    render(<PetPager items={[{ id: 'a' }, { id: 'b' }]} label="Pets" renderItem={(item) => <span>{item.id}</span>} />);
    expect(screen.queryByRole('group', { name: 'Páginas de pets' })).toBeNull();
  });
});
