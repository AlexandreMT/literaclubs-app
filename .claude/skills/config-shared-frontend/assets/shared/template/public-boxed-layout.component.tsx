type PublicBoxedLayoutProps = {
  children: React.ReactNode;
};

export function PublicBoxedLayout({ children }: PublicBoxedLayoutProps) {
  return (
    <main className="relative min-h-screen overflow-hidden bg-background text-foreground">
      <div className="relative mx-auto flex min-h-screen w-full max-w-screen-2xl flex-col px-6 py-6 sm:py-8">
        {children}
      </div>
    </main>
  );
}
