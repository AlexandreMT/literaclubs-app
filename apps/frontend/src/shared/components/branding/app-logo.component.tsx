import { useTranslations } from 'next-intl';
import { cn } from '@/shared/lib/class-name.util';

const LOGO_PREFIX = 'Litera';
const LOGO_SUFFIX = 'Clubs';

type LogoSize = 'sm' | 'md' | 'lg';

const textSizeClasses: Record<LogoSize, string> = {
  sm: 'text-base',
  md: 'text-xl',
  lg: 'text-2xl',
};

type AppLogoProps = {
  size?: LogoSize;
  showText?: boolean;
  className?: string;
  priority?: boolean;
};

export function AppLogo({ size = 'md', showText = true, className }: AppLogoProps) {
  const t = useTranslations();

  return (
    <span
      className={cn(
        'inline-flex items-baseline font-display font-semibold leading-none tracking-[-0.025em]',
        textSizeClasses[size],
        className,
      )}
      {...(showText
        ? {}
        : { role: 'img', 'aria-label': t('components.appLogo.label', { name: LOGO_PREFIX + LOGO_SUFFIX }) })}
    >
      <span className="text-foreground" aria-hidden={showText ? undefined : true}>
        {showText ? LOGO_PREFIX : LOGO_PREFIX[0]}
      </span>
      <span className="text-primary" aria-hidden={showText ? undefined : true}>
        {showText ? LOGO_SUFFIX : LOGO_SUFFIX[0]}
      </span>
    </span>
  );
}
