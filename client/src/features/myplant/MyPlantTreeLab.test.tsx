import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MyPlantTreeLab } from './MyPlantTreeLab';

describe('MyPlantTreeLab', () => {
  it('does not render for non-admin users', () => {
    render(<MyPlantTreeLab isAdmin={false} realGrowthDay={6} ageLabel="12 dias" previewDay={null} onPreviewChange={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Prévia admin' })).not.toBeInTheDocument();
  });

  it('only updates the local preview value and exposes a reset to real state', () => {
    const onPreviewChange = vi.fn();
    render(<MyPlantTreeLab isAdmin realGrowthDay={6} ageLabel="12 dias" previewDay={null} onPreviewChange={onPreviewChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Prévia admin' }));
    expect(screen.getByText('Estado real')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '15' }));
    expect(onPreviewChange).toHaveBeenCalledWith(15);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao estado real' }));
    expect(onPreviewChange).toHaveBeenLastCalledWith(null);
  });
});
