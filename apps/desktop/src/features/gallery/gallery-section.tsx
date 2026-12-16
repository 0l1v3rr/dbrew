export type GallerySectionProps = {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
};

export function GallerySection({
  id,
  title,
  description,
  children,
}: GallerySectionProps): React.JSX.Element {
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </header>
      {children}
    </section>
  );
}
