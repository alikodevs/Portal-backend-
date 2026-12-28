import { Container, FeatureCard, H2 } from "@/components/marketing/ui";
import { OrangeHero } from "@/components/marketing/Layout";
import { CompareTable, CtaCard, Faq, FiveTools, PricingCards, SetupTimeline } from "@/components/marketing/sections";
import { iconFor, useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

export default function Pricing() {
  const { pages, faqs, addons, plans, site } = useSite();
  useSeo(`Pricing · ${site.name}`, `${plans.map((p) => `${p.name} $${p.yearly}`).join(", ")} per user a month, billed yearly. Every practice area and free client logins on every plan.`);
  return (
    <>
      <OrangeHero>
        <Container className="pb-16 pt-14 text-center md:pt-16">
          <p className="mb-4 text-sm font-bold">Pricing</p>
          <h1 className="pp-display mx-auto max-w-[900px] text-[40px] md:text-[64px]">{pages.pricing.title}</h1>
          <p className="mx-auto mt-5 max-w-[580px] text-[18px] font-medium text-pp-brown">{pages.pricing.lede}</p>
        </Container>
      </OrangeHero>
      <section className="bg-pp-peach pb-20 pt-4 md:pb-[110px]">
        <Container className="text-center"><PricingCards /></Container>
      </section>
      <section className="pt-20 md:pt-[110px]"><Container><H2>Compare plans</H2><CompareTable /></Container></section>
      <FiveTools />
      {addons.length > 0 && <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>Add-ons and larger firms</H2>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {addons.map((a) => <FeatureCard key={a.title} icon={iconFor(a.icon)} title={a.title} text={a.text} />)}
          </div>
        </Container>
      </section>}
      <SetupTimeline />
      <section className="pt-20 md:pt-[110px]"><Container><H2>Pricing questions</H2><Faq items={faqs.pricing} /></Container></section>
      <CtaCard title="Questions about the right plan?" text="Book 20 minutes and we'll size it with you." cta={["Book a demo", PATHS.demo]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
