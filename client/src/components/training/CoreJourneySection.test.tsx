import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CoreJourneySection } from './CoreJourneySection';

describe('CoreJourneySection', () => {
  it('distinguishes completed, current, future, and 10/20/30 milestone markers', () => {
    const workoutDates = Array.from({ length: 10 }, (_, index) => new Date(2026, 8, index + 1));
    const { container } = render(<CoreJourneySection workoutDates={workoutDates} />);

    expect(screen.getByText('10 de 30')).toBeInTheDocument();
    expect(container.querySelector('[data-day="9"]')).toHaveAttribute('data-state', 'complete');
    expect(container.querySelector('[data-day="10"]')).toHaveAttribute('data-state', 'current');
    expect(container.querySelector('[data-day="10"]')).toHaveAttribute('aria-current', 'step');
    expect(container.querySelector('[data-day="20"]')).toHaveAttribute('data-state', 'future');
    expect(container.querySelector('[data-day="30"]')).toHaveAttribute('data-state', 'future');
    expect(container.querySelectorAll('.core-journey__seed.is-milestone em')).toHaveLength(3);
    expect(screen.getByText('Concluído')).toBeInTheDocument();
    expect(screen.getByText('Atual')).toBeInTheDocument();
    expect(screen.getByText('Futuro')).toBeInTheDocument();
  });
});
