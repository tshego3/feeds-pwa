import type { KeyboardEvent } from 'react';

// Props that make a non-button element (a whole card) work like a button:
// focusable, announced as a button, and activated with Enter or Space.
export function pressableProps(onPress: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onPress,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.target !== e.currentTarget) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPress();
      }
    },
  };
}
