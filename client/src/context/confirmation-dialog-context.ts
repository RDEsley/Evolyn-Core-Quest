import { createContext, useContext } from 'react';
import type { LucideIcon } from 'lucide-react';

export type ConfirmVariant = 'default' | 'destructive';

export interface ConfirmActionOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  icon?: LucideIcon;
  onConfirm?: () => void | Promise<void>;
}

interface ConfirmationValue {
  confirmAction: (options: ConfirmActionOptions) => Promise<boolean>;
}

export const ConfirmationContext = createContext<ConfirmationValue | null>(null);

export function useConfirmation() {
  const value = useContext(ConfirmationContext);
  if (!value) throw new Error('useConfirmation must be used within ConfirmationDialogProvider');
  return value;
}
