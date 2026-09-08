import {
  AlarmClock,
  BookOpen,
  Brain,
  Circle,
  Coffee,
  Dumbbell,
  Droplets,
  HeartPulse,
  Leaf,
  Moon,
  ShieldPlus,
  Star,
} from 'lucide-react';
import type { PersonalNotificationIcon } from '@shared/reminders';

/** Ícones disponíveis para lembretes pessoais — usado na prévia, no picker e na lista. */
export const REMINDER_ICON_COMPONENTS = {
  neutral: Circle,
  water: Droplets,
  leaf: Leaf,
  workout: Dumbbell,
  study: BookOpen,
  health: ShieldPlus,
  alarm: AlarmClock,
  heart: HeartPulse,
  star: Star,
  moon: Moon,
  coffee: Coffee,
  brain: Brain,
} satisfies Record<PersonalNotificationIcon, typeof Circle>;
