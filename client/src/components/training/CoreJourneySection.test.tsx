import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CoreJourneySection } from './CoreJourneySection';

describe('CoreJourneySection', () => {
  it('shows only the three milestones and exposes the full accessible progress', () => {
    const workoutDates = Array.from({ length: 10 }, (_, index) => new Date(2026, 8, index + 1));
    const { container } = render(<CoreJourneySection workoutDates={workoutDates} />);

    expect(screen.getByText('10/30')).toBeInTheDocument();
    expect(container.querySelectorAll('.core-journey__trail > span')).toHaveLength(3);
    expect(container.querySelector('.core-journey__trail')).toHaveTextContent('✓ 10');
    expect(container.querySelector('.core-journey__trail')).toHaveTextContent('20');
    expect(container.querySelector('[role="progressbar"]')).toHaveAttribute('aria-valuenow', '10');
    expect(screen.getByText('Próximo marco: dia 20')).toBeInTheDocument();
    expect(container.querySelector('.core-journey__legend')).not.toBeInTheDocument();
  });
});
