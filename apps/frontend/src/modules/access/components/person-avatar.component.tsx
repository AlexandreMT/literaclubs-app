import { cva } from 'class-variance-authority';
import { useLocale } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';
import { initialsOf } from '../data/role-review.util';

// The mockup's `.av`: the person's initials in a circle; `wine` marks the signed-in person, `lg` the found account in P2.
const avatarVariants = cva(
  'inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold tracking-normal',
  {
    variants: {
      tone: {
        default: 'bg-secondary text-secondary-foreground',
        wine: 'bg-wine text-wine-foreground',
      },
      size: {
        default: 'size-8 text-xs',
        lg: 'size-10 text-sm',
      },
    },
    defaultVariants: { tone: 'default', size: 'default' },
  },
);

type PersonAvatarProps = {
  name: string;
  tone?: 'default' | 'wine';
  size?: 'default' | 'lg';
  className?: string;
};

/** Decorative: the name always sits beside it. */
export function PersonAvatar({ name, tone, size, className }: PersonAvatarProps) {
  const locale = useLocale();
  return (
    <span aria-hidden className={cn(avatarVariants({ tone, size }), className)}>
      {initialsOf(name, locale)}
    </span>
  );
}
