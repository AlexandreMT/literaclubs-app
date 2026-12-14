import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/class-name.util';

export type ClubDetailRowProps = {
  label: string;
  children: ReactNode;
  className?: string;
};

/** A labelled value in a club summary (`.ex-kv`): the overline over the value, rows split by a border. */
export function ClubDetailRow({ label, children, className }: ClubDetailRowProps) {
  return (
    <div className="border-b border-border py-3.5 last:border-b-0">
      <p className="overline-label text-muted-foreground">{label}</p>
      <div className={cn('mt-1 text-sm', className)}>{children}</div>
    </div>
  );
}
