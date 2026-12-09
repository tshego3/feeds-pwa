import type { CSSProperties } from 'react';
import { Box } from '@mantine/core';
import { alpha, tokens } from '../theme';

// Legibility layers for text over a photo: a progressive blur that is
// strongest at the bottom and fades out towards the top (a masked
// backdrop-filter), plus a dark gradient. Both sit at zIndex -1, so the
// parent needs `position: relative` and `isolation: isolate`, with the photo
// rendered before this at zIndex -1 too.
export function PhotoScrim({ height = '70%' }: { readonly height?: string }) {
  const fade = 'linear-gradient(to top, black 35%, transparent 100%)';
  return (
    <>
      <Box
        aria-hidden
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          height,
          zIndex: -1,
          backdropFilter: 'blur(28px) saturate(140%)',
          WebkitBackdropFilter: 'blur(28px) saturate(140%)',
          maskImage: fade,
          WebkitMaskImage: fade,
        }}
      />
      <Box
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          zIndex: -1,
          background: `linear-gradient(to top, ${alpha(tokens.scrim, 85)} 0%, ${alpha(tokens.scrim, 50)} 40%, transparent 72%)`,
        }}
      />
    </>
  );
}

// Dark backing for the text block itself, so a tall block (long title plus
// summary) never climbs out of the card-level gradient onto bright photo.
// The extra top padding is where the backing fades out, above the text.
export const TEXT_SCRIM_FADE_PX = 56;
export const textScrimStyle: CSSProperties = {
  backgroundImage: `linear-gradient(to top, ${alpha(tokens.scrim, 70)} 0%, ${alpha(tokens.scrim, 55)} calc(100% - ${TEXT_SCRIM_FADE_PX}px), transparent 100%)`,
};
