import { textStyles, tokens } from '../theme';

// Material 3 filter chip on Mantine Chip: outlined when off, filled with a
// check when on. Chip.Group owns the checked state; these styles mirror it.
// 44px tall to meet the touch-target minimum.
export function filterChipStyles(checked: boolean) {
  return {
    label: {
      ...textStyles.subhead,
      height: 44,
      paddingInline: 16,
      color: checked ? tokens.onPrimary : tokens.onSurface,
      backgroundColor: checked ? tokens.primary : 'transparent',
      border: `1px solid ${checked ? tokens.primary : tokens.outlineVariant}`,
    },
    iconWrapper: { color: tokens.onPrimary },
    checkIcon: { color: tokens.onPrimary },
  };
}
