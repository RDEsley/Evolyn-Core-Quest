import {
  Apple, Baby, BedDouble, Bell, Bike, BookOpen, Brain, Briefcase, Car, Church, CircleCheck, Coffee, Dog, Droplet,
  Dumbbell, Flower2, Footprints, Gamepad2, GraduationCap, HandHeart, Heart, House, Languages, Laptop, Moon, Music,
  PenLine, Phone, Pill, ShoppingCart, ShowerHead, Sparkles, Sun, Tv, Users, Utensils, Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { RoutineIcon } from '@shared/routine';

export const BLOCK_ICONS: Record<RoutineIcon, LucideIcon> = {
  'circle-check': CircleCheck, footprints: Footprints, dumbbell: Dumbbell, bike: Bike, briefcase: Briefcase,
  laptop: Laptop, 'book-open': BookOpen, 'graduation-cap': GraduationCap, languages: Languages, brain: Brain,
  coffee: Coffee, utensils: Utensils, apple: Apple, droplet: Droplet, pill: Pill, 'bed-double': BedDouble,
  moon: Moon, sun: Sun, sparkles: Sparkles, heart: Heart, 'hand-heart': HandHeart, music: Music,
  'gamepad-2': Gamepad2, tv: Tv, 'shopping-cart': ShoppingCart, house: House, car: Car, baby: Baby, dog: Dog,
  phone: Phone, users: Users, 'pen-line': PenLine, 'flower-2': Flower2, church: Church,
  'shower-head': ShowerHead, wallet: Wallet, bell: Bell,
};

export function BlockIcon({ icon, size = 20 }: { icon: string; size?: number }) {
  const Icon = BLOCK_ICONS[icon as RoutineIcon] ?? CircleCheck;
  return <Icon size={size} strokeWidth={2.5} aria-hidden />;
}
