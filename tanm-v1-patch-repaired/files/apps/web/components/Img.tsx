/* eslint-disable @next/next/no-img-element */
// Plain <img> is used on purpose: images come from the API's asset endpoint or admin-entered URLs,
// so there is no fixed host list for next/image to optimise against.
export function Img({ src, alt, className }: { src?: string | null; alt: string; className?: string }) {
  if (!src) return <div className={`image-placeholder ${className ?? ""}`} role={alt ? "img" : undefined} aria-label={alt || undefined} aria-hidden={alt ? undefined : true}><span aria-hidden="true">T</span></div>;
  return <img src={src} alt={alt} loading="lazy" className={className} />;
}
