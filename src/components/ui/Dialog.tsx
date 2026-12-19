'use client';

import type { ComponentPropsWithoutRef } from 'react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

type DialogProps = Omit<ComponentPropsWithoutRef<'div'>, 'role' | 'aria-modal'> & {
  /** Id of the heading that names the dialog. */
  'aria-labelledby': string;
  onClose: () => void;
  /** While true (e.g. a transaction is in flight) Escape is ignored. */
  isBusy?: boolean;
};

/**
 * Modal dialog shell: dialog semantics, focus trap, Escape to close and focus
 * returned to the trigger. Mount it only while the dialog is open.
 */
export default function Dialog({ onClose, isBusy = false, ...props }: DialogProps) {
  const ref = useFocusTrap<HTMLDivElement>(true, () => {
    if (!isBusy) onClose();
  });

  return <div {...props} ref={ref} role="dialog" aria-modal="true" />;
}
