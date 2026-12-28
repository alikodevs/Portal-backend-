import { ButtonLink, Container } from "@/components/marketing/ui";
import { OrangeHero } from "@/components/marketing/Layout";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

export default function NotFound() {
  useSeo("Page not found · Practice Portal");
  return (
    <OrangeHero>
      <Container className="pb-28 pt-20 text-center md:pb-36 md:pt-28">
        <p className="pp-display text-[96px] md:text-[150px]">404</p>
        <h1 className="mt-2 text-[28px] font-extrabold tracking-tight md:text-[36px]">This page isn't here.</h1>
        <p className="mx-auto mt-3 max-w-[480px] font-medium text-pp-brown">The link may be old or mistyped. Go home, or sign in to your firm or your case.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <ButtonLink to={PATHS.home}>Go to home</ButtonLink>
          <ButtonLink to={PATHS.signIn} variant="glass">Sign in</ButtonLink>
        </div>
      </Container>
    </OrangeHero>
  );
}
