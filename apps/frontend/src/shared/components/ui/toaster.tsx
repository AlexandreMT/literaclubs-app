'use client';

import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';

// Inline styles: sonner's own selectors outrank utility classes.
export function Toaster() {
  return (
    <Sonner
      position="bottom-right"
      closeButton
      style={
        {
          '--normal-bg': 'var(--ink)',
          '--normal-text': 'var(--background)',
          '--normal-border': 'var(--ink)',
          '--border-radius': '2px',
          fontFamily: 'var(--font-sans)',
        } as CSSProperties
      }
      toastOptions={{
        style: { padding: '0.75rem 1rem', fontSize: '0.875rem', boxShadow: 'var(--shadow-lift)' },
        actionButtonStyle: {
          background: 'none',
          color: 'var(--background)',
          padding: 0,
          height: 'auto',
          fontSize: 'inherit',
          fontWeight: 600,
          textDecoration: 'underline',
          textUnderlineOffset: '3px',
        },
      }}
    />
  );
}
