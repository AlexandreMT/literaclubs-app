import type { ReactNode } from 'react';

type StatePageProps = {
  title: ReactNode;
  description: ReactNode;
  children?: ReactNode;
};

/** Full-page notice for a state the user cannot work around (not found, unexpected error). */
export function StatePage({ title, description, children }: StatePageProps) {
  return (
    <main className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-5 py-10 text-center">
      <h1 className="text-3xl">{title}</h1>
      <p className="text-sm text-muted-foreground">{description}</p>
      {children ? <div className="flex flex-wrap justify-center gap-3">{children}</div> : null}
    </main>
  );
}
