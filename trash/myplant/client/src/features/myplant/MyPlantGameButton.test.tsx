import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Circle } from 'lucide-react';
import { MyPlantGameButton } from './MyPlantGameButton';

const playClick = vi.hoisted(() => vi.fn());
vi.mock('@/lib/sounds', () => ({ playClick }));

describe('MyPlantGameButton sound feedback', () => {
  beforeEach(() => vi.clearAllMocks());

  it('plays one click from the active sound pack and invokes the action once', () => {
    const onClick = vi.fn();
    render(<MyPlantGameButton variant="blue" icon={Circle} label="Share" onClick={onClick} />);

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    expect(playClick).toHaveBeenCalledOnce();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('does not play or invoke a disabled action', () => {
    const onClick = vi.fn();
    render(<MyPlantGameButton variant="blue" icon={Circle} label="Share" onClick={onClick} disabled />);

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    expect(playClick).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });
});
