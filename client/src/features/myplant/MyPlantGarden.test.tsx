import type { PropsWithChildren } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlantHomeSnapshot } from '@shared/myplant';
import { EMPTY_MYPLANT_QA_PREVIEW } from './myplant-qa-preview';
import { MyPlantGarden } from './MyPlantGarden';

vi.mock('./MyPlantScene', () => ({ MyPlantScene: ({ children }: PropsWithChildren) => <div>{children}</div> }));
vi.mock('./PassiveGroundLeaves', () => ({ PassiveGroundLeaves: () => null }));
vi.mock('./MyPlantTreeSpeech', () => ({ MyPlantTreeSpeech: () => null }));
vi.mock('./MyPlantTreeLab', () => ({ MyPlantTreeLab: () => null }));
vi.mock('./BeeBoostButton', () => ({ BeeBoostButton: () => null }));
vi.mock('./FloatingFeedbackLayer', () => ({ FloatingFeedbackLayer: () => null }));
vi.mock('./MyPlantGameButton', () => ({ MyPlantGameButton: () => null }));
vi.mock('./MyPlantMusicButton', () => ({ MyPlantMusicButton: () => null }));
vi.mock('./WaterHoldButton', () => ({ WaterHoldButton: () => null }));

const snapshot = {
  plant_id: 'plant-1',
  species: 'sprout_01',
  pot: 'default',
  growth_day: 7,
  stage: 'd4',
  total_water_ml: 500,
  planted_at: '2026-09-01T12:00:00.000Z',
  today: { day_key: '2026-09-30', water_ml: 500, goal_ml: 1_000, percent: 0.5, growth_awarded: false },
  passive: { accrued_leaves: 0, accrued_golden_leaves: 0, accrued_total: 0, pending_leaves: [], cap: 100, claimable: false, last_generation_at: '2026-09-30T00:00:00.000Z' },
  boost: { active: false, boost_until: null, multiplier: 1, free_used_today: false, rewarded_ads_used: 0, rewarded_ads_remaining: 0, rewarded_ads_available: false, butterfly_available: false, butterfly_next_check_at: null, golden_bonus_pp: 0 },
  display_name: 'Plantinha',
  level: { level: 2, label: 'Nível 2' },
  settings: { reminders_enabled: false, reminder_start: '08:00', reminder_end: '20:00', reminder_interval_minutes: 180, cup_size_ml: 250, daily_water_goal_ml: 1_000, water_goal_mode: 'standard', custom_phrase_capacity: 5, tree_skin_id: 'myplant_tree_classic', ground_skin_id: 'myplant_ground_meadow', leaf_skin_id: 'myplant_leaves_verdant', custom_phrases: [] },
  rewards: [],
  pending_gifts: [],
} as PlantHomeSnapshot;

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="route-location">{location.pathname}</output>;
}

function renderGarden(introOpen = false) {
  return render(
    <MemoryRouter initialEntries={['/myplant']}>
      <LocationProbe />
      <MyPlantGarden
        snapshot={snapshot}
        growthDay={7}
        growthStage="d4"
        previewActive={false}
        ageLabel="17 dias de vida"
        isAdmin={false}
        previewDay={null}
        onPreviewChange={vi.fn()}
        adminPreview={EMPTY_MYPLANT_QA_PREVIEW}
        onAdminPreviewPatch={vi.fn()}
        onAdminPreviewReset={vi.fn()}
        onAdminPreviewModeChange={vi.fn()}
        onAdminPreviewGiftOpen={vi.fn()}
        onAdminPreviewGrowthReplay={vi.fn()}
        speechEnabled={false}
        background="day"
        reaction="idle"
        watering={false}
        settingsSaving={false}
        claiming={false}
        giftClaiming={false}
        waterProgress={0}
        feedbacks={[]}
        onFeedbackExpire={vi.fn()}
        muted={false}
        musicAvailable={false}
        globalSound={true}
        musicBlocked={false}
        boostActive={false}
        onMusicToggle={vi.fn()}
        onWater={vi.fn(async () => undefined)}
        onHoldingChange={vi.fn()}
        onClaimPassive={vi.fn()}
        sharingPhoto={false}
        onShare={vi.fn()}
        onBeeBoost={vi.fn()}
        onBeeActiveChange={vi.fn()}
        onButterflyCollect={vi.fn()}
        onGiftCollect={vi.fn()}
        boostActionBusy={false}
        onCaptureReady={vi.fn()}
        introOpen={introOpen}
      />
    </MemoryRouter>,
  );
}

describe('MyPlantGarden navigation and first-visit camera hint', () => {
  beforeEach(() => localStorage.removeItem('evolyn:myplant-camera-hint:v1'));

  it('opens plant editing from anywhere in the plant header', () => {
    renderGarden();
    fireEvent.click(screen.getByRole('link', { name: 'Editar nome e frases de Plantinha' }));
    expect(screen.getByTestId('route-location')).toHaveTextContent('/myplant/customize');
  });

  it('shows a camera hint after the intro and hides it once the camera is activated', () => {
    const firstVisit = renderGarden(true);
    expect(screen.queryByText(/Câmera livre ·/)).not.toBeInTheDocument();
    firstVisit.unmount();
    renderGarden(false);
    expect(screen.getByText(/Câmera livre ·/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ativar câmera livre' }));
    expect(screen.queryByText(/Câmera livre ·/)).not.toBeInTheDocument();
  });
});
