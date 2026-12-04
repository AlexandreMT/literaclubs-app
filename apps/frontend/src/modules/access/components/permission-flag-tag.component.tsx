import type { ReactNode } from 'react';
import { cva } from 'class-variance-authority';
import { useTranslations } from 'next-intl';
import { Eye, KeyRound } from 'lucide-react';
import { type PermissionFlag, type PlatformPermission, permissionDefinitionOf } from '@literaclubs/shared';
import { cn } from '@/shared/lib/class-name.util';

// The mockup's `.tg` labels: system role, permission flags, draft changes and quiet states.
const accessTagVariants = cva(
  'inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 align-middle font-sans text-[0.6875rem] leading-4 font-semibold tracking-[0.02em] whitespace-nowrap',
  {
    variants: {
      tone: {
        system: 'border border-border text-muted-foreground',
        sensitive: 'bg-wine/10 text-wine',
        critical: 'bg-destructive/10 text-destructive',
        added: 'bg-primary/12 text-primary',
        removed: 'bg-destructive/10 text-destructive',
        muted: 'bg-muted text-muted-foreground',
      },
    },
  },
);

export type AccessTagTone = 'system' | 'sensitive' | 'critical' | 'added' | 'removed' | 'muted';

export function AccessTag({
  tone,
  className,
  children,
}: {
  tone: AccessTagTone;
  className?: string;
  children: ReactNode;
}) {
  return <span className={cn(accessTagVariants({ tone }), className)}>{children}</span>;
}

const FLAG_ICONS = { sensitive: Eye, critical: KeyRound } satisfies Record<PermissionFlag, typeof Eye>;

/** "Dados pessoais" or "Crítica" beside a permission; nothing for an unflagged one. */
export function PermissionFlagTag({ permission }: { permission: PlatformPermission }) {
  const flag = permissionDefinitionOf(permission).flag;
  return flag === null ? null : <FlagTag flag={flag} />;
}

/** The flag tag by itself, for the legend of the marks. */
export function FlagTag({ flag }: { flag: PermissionFlag }) {
  const t = useTranslations('access.flags');
  const Icon = FLAG_ICONS[flag];

  return (
    <AccessTag tone={flag}>
      <Icon className="size-3" aria-hidden />
      {t(flag)}
    </AccessTag>
  );
}
