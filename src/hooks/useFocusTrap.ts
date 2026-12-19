import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR =
  'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * Hook to trap focus within a container element.
 * Used for modals and dialogs to ensure keyboard users stay within the interactive area.
 *
 * @param isActive - Whether the focus trap should be active
 * @param onEscape - Callback when Escape key is pressed
 */
export function useFocusTrap<T extends HTMLElement = HTMLElement>(
  isActive: boolean = true,
  onEscape?: () => void
) {
  const containerRef = useRef<T>(null);
  const onEscapeRef = useRef(onEscape);

  // Kept in a ref so an inline callback does not re-arm the trap (and move focus)
  // on every render of the caller.
  useEffect(() => {
    onEscapeRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const container = containerRef.current;
    if (!isActive || !container) return;

    // Read on demand: dialog content and disabled states change while it is open.
    const getFocusable = () =>
      Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
        (element) => !element.matches(':disabled')
      );

    // Restored when the trap is deactivated.
    const previousActiveElement = document.activeElement as HTMLElement | null;
    getFocusable()[0]?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement;
      // Focus falls back to <body> when the focused control is disabled or removed.
      const focusLost = active === document.body;
      if (!focusLost && !container.contains(active)) return;

      if (e.key === 'Escape') {
        // A nested widget (e.g. a listbox) may already have consumed the key.
        if (!e.defaultPrevented) onEscapeRef.current?.();
        return;
      }

      if (e.key !== 'Tab') return;

      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const wrapFrom = e.shiftKey ? first : last;

      if (focusLost || !first || active === wrapFrom) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousActiveElement?.focus();
    };
  }, [isActive]);

  return containerRef;
}
