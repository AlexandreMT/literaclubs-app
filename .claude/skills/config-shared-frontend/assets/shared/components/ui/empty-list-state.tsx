import Image from 'next/image';
import { useTranslations } from 'next-intl';

type EmptyListStateProps = {
  title: string;
  subtitle: string;
  imageAlt?: string;
};

export function EmptyListState({ title, subtitle, imageAlt }: EmptyListStateProps) {
  const t = useTranslations();

  return (
    <div className="surface-paper flex flex-col items-center gap-3 rounded-sm p-10 text-center text-sm text-muted-foreground">
      <div className="w-full max-w-4xl">
        <Image
          src="/illustrations/empty-list-dark.svg"
          alt={imageAlt ?? t('components.emptyListState.imageAlt')}
          width={1200}
          height={700}
          priority
          className="mx-auto h-auto w-full max-w-2xl object-contain"
        />
      </div>

      <div className="space-y-1">
        <h3 className="text-xl text-foreground md:text-2xl">{title}</h3>
        <p className="text-sm text-muted-foreground md:text-base">{subtitle}</p>
      </div>
    </div>
  );
}
