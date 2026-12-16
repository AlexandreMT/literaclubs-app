import { cn } from '@/shared/lib/class-name.util';
import type { StageMark } from '../data/club-reading-display.util';

const MARK_CLASSES: Record<StageMark, string> = { done: 'bg-primary', now: 'bg-accent', next: 'bg-muted' };

export type ClubReadingStageStripProps = { marks: StageMark[]; label: string; className?: string };

/** One mark per stage (the LC-34 goal marks): `primary` discussed, `accent` current, `muted` ahead. */
export function ClubReadingStageStrip({ marks, label, className }: ClubReadingStageStripProps) {
  return (
    <div role="img" aria-label={label} className={cn('grid auto-cols-fr grid-flow-col gap-[3px]', className)}>
      {marks.map((mark, index) => (
        <span key={index} className={cn('h-2 rounded-[1px]', MARK_CLASSES[mark])} />
      ))}
    </div>
  );
}
