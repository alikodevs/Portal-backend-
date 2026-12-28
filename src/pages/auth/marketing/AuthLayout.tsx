import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import logoLight from "@/assets/brand/logo-light.png";
import iconOrange from "@/assets/brand/icon-orange.png";
import { PATHS } from "@/lib/marketing/routes";
import { useSite } from "@/lib/marketing/site";
import { PREVIEW } from "@/lib/marketing/api";

/** Orange split screen: message on the left, white card on the right. Logo on a white plate. */
export default function AuthLayout({ side, sideText, children, topRight }: { side: string; sideText: string; children: ReactNode; topRight?: ReactNode }) {
  const { site } = useSite();
  return (
    <div className="pp pp-orange-bg relative min-h-screen overflow-hidden text-pp-navy">
      <img src={iconOrange} alt="" aria-hidden className="pointer-events-none absolute -bottom-40 -right-28 hidden w-[620px] opacity-[.12] mix-blend-multiply lg:block" />
      <div className="relative flex items-center justify-between px-5 pt-5 md:px-[60px] md:pt-7">
        <Link to={PATHS.home} aria-label={`${site.name} home`} className="inline-flex rounded-[20px] bg-white px-5 py-3.5 shadow-pp-nav">
          <img src={logoLight} alt={site.name} width={202} height={48} className="h-9 w-auto md:h-12" />
        </Link>
        <div className="hidden text-[14.5px] font-semibold sm:block">{topRight}</div>
      </div>
      <main className="relative mx-auto grid max-w-[1240px] items-start gap-10 px-5 pb-16 pt-10 md:px-[60px] lg:grid-cols-[1fr_500px] lg:gap-16 lg:pt-16">
        <div className="hidden lg:block lg:pt-12">
          <h1 className="pp-display max-w-[520px] text-[60px] leading-[.98] tracking-[-0.045em] xl:text-[68px]">{side}</h1>
          <p className="mt-5 max-w-[440px] text-[18px] font-medium leading-relaxed text-pp-brown">{sideText}</p>
        </div>
        <div className="w-full rounded-[32px] bg-white p-7 shadow-pp-float md:p-9">
          {PREVIEW && <p className="mb-5 rounded-[14px] bg-pp-peach px-4 py-3 text-[13.5px] text-pp-brown">Website preview. Sign-in connects once the site is live on {site.domain}.</p>}
          {children}
        </div>
      </main>
    </div>
  );
}

export function CardHeader({ title, sub }: { title: string; sub: string }) {
  return (
    <>
      <img src={iconOrange} alt="" aria-hidden width={56} height={56} className="mb-4 h-14 w-14" />
      <h2 className="text-[28px] font-extrabold tracking-tight">{title}</h2>
      <p className="mb-5 mt-1 text-[15px] text-pp-sub">{sub}</p>
    </>
  );
}
