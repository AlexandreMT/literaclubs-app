import { useTranslations } from 'next-intl';
import { RolesPageHead } from '@/modules/access';

const SKELETON_ROWS = [
  { name: 'w-2/5', description: 'w-[70%]' },
  { name: 'w-[32%]', description: 'w-3/5' },
  { name: 'w-[36%]', description: 'w-[66%]' },
];

/** "Carregando": the head without counts and a skeleton of the role list (state sheet of the mockup). */
export default function RolesLoading() {
  const t = useTranslations('access.roles');

  return (
    <>
      <RolesPageHead current="roles" />
      <div className="surface-paper mt-6 rounded-sm">
        {SKELETON_ROWS.map((row, index) => (
          <div key={index} className="grid gap-2 border-t px-5 py-4 first:border-t-0" aria-hidden>
            <span className={`block h-[1.1rem] rounded-sm bg-muted motion-safe:animate-pulse ${row.name}`} />
            <span className={`block h-3 rounded-sm bg-muted motion-safe:animate-pulse ${row.description}`} />
          </div>
        ))}
        <p className="sr-only" role="status">
          {t('loading')}
        </p>
      </div>
    </>
  );
}
