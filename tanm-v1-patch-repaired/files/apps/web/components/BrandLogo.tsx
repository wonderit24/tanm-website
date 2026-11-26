import { Img } from "./Img";

/**
 * The TANM mark. If NEXT_PUBLIC_LOGO_URL is set (for example /brand/tanm-logo.png, a file placed in apps/web/public/brand/),
 * the official logo is shown; otherwise a text wordmark in the brand colours is used. See apps/web/public/brand/README.txt.
 */
export function BrandLogo({ showName = true }: { showName?: boolean }) {
  const logo = process.env.NEXT_PUBLIC_LOGO_URL;
  return (
    <span className="inline-flex items-center gap-2">
      {logo ? (
        <Img src={logo} alt="TANM logo" className="h-9 w-auto" />
      ) : (
        <span aria-hidden className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-accent text-sm font-extrabold text-white ring-2 ring-highlight">T</span>
      )}
      <span className="leading-tight">
        <span className="block text-lg font-extrabold tracking-tight text-accent">TANM</span>
        {showName && <span className="hidden text-[11px] font-medium text-muted sm:block">Teens Aflame Network Ministry</span>}
      </span>
    </span>
  );
}
