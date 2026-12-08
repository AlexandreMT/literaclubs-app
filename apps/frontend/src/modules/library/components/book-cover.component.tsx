'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useFormatter } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';

export type BookCoverSize = 'sm' | 'md' | 'lg' | 'fill';
export type BookCoverTone = 'primary' | 'wine' | 'ink' | 'amber' | 'paper' | 'muted';

export type BookCoverProps = {
  title: string;
  authors?: readonly string[];
  coverUrl?: string;
  size?: BookCoverSize;
  tone?: BookCoverTone;
  decorative?: boolean;
  className?: string;
};

const TONES: readonly BookCoverTone[] = ['primary', 'wine', 'ink', 'amber', 'paper', 'muted'];

const TONE_CLASSES: Record<BookCoverTone, string> = {
  primary: 'bg-primary text-primary-foreground',
  wine: 'bg-wine text-wine-foreground',
  ink: 'bg-ink text-background',
  amber: 'bg-accent text-ink',
  paper: 'bg-secondary text-secondary-foreground',
  muted: 'bg-muted-foreground text-background',
};

const SIZE_CLASSES: Record<BookCoverSize, string> = {
  sm: 'h-16 w-11 p-1.5 text-[0.42rem] leading-[1.1]',
  md: 'h-20 w-14 px-1.5 pt-1.5 pb-1 text-[0.5rem] leading-[1.1]',
  lg: 'h-32 w-[5.5rem] p-2.5 text-[0.78rem] leading-[1.1]',
  fill: 'aspect-[2/3] w-full p-2 text-[0.7rem] leading-[1.1]',
};

const IMAGE_BOX_CLASSES: Record<BookCoverSize, string> = {
  sm: 'h-16 w-11',
  md: 'h-20 w-14',
  lg: 'h-32 w-[5.5rem]',
  fill: 'aspect-[2/3] w-full',
};

const AUTHOR_SIZE_CLASSES: Record<Exclude<BookCoverSize, 'sm'>, string> = {
  md: 'text-[0.4rem]',
  lg: 'text-[0.5rem]',
  fill: 'text-[0.48rem]',
};

const IMAGE_SIZES: Record<BookCoverSize, string> = {
  sm: '44px',
  md: '56px',
  lg: '88px',
  fill: '(min-width: 640px) 16vw, 33vw',
};

function toneForTitle(title: string): BookCoverTone {
  let hash = 0;
  for (let index = 0; index < title.length; index += 1) {
    hash = (hash * 31 + title.charCodeAt(index)) >>> 0;
  }
  return TONES[hash % TONES.length];
}

function isImageSrc(url?: string): url is string {
  return Boolean(url && /^(\/|https?:\/\/)/.test(url));
}

/** Book cover image with a typographic editorial placeholder matching the mockup's `.ex-cover` palette. */
export function BookCover({
  title,
  authors = [],
  coverUrl,
  size = 'md',
  tone,
  decorative = true,
  className,
}: BookCoverProps) {
  const format = useFormatter();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = isImageSrc(coverUrl) && failedUrl !== coverUrl;

  if (showImage) {
    return (
      <div
        aria-hidden={decorative || undefined}
        className={cn(
          'relative shrink-0 overflow-hidden rounded-sm bg-muted shadow-paper',
          IMAGE_BOX_CLASSES[size],
          className,
        )}
      >
        <Image
          src={coverUrl}
          alt={decorative ? '' : title}
          fill
          sizes={IMAGE_SIZES[size]}
          className="object-cover"
          onError={() => setFailedUrl(coverUrl)}
        />
      </div>
    );
  }

  const resolvedTone = tone ?? toneForTitle(title);

  return (
    <div
      aria-hidden={decorative || undefined}
      className={cn(
        'relative flex shrink-0 flex-col justify-between overflow-hidden rounded-sm font-display font-semibold tracking-[-0.01em] shadow-paper',
        TONE_CLASSES[resolvedTone],
        SIZE_CLASSES[size],
        className,
      )}
    >
      <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-[3px] bg-ink/20" />
      <span className="line-clamp-4 pl-0.5">{title}</span>
      {size !== 'sm' && authors.length > 0 ? (
        <small
          className={cn(
            'line-clamp-2 pl-0.5 font-sans font-medium tracking-[0.04em] uppercase opacity-80',
            AUTHOR_SIZE_CLASSES[size],
          )}
        >
          {format.list(authors)}
        </small>
      ) : null}
    </div>
  );
}
