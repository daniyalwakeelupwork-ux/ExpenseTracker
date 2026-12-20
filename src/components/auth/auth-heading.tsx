export function AuthHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-[32px] font-medium leading-tight tracking-[-0.02em] text-ink">{title}</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">{description}</p>
    </div>
  );
}
