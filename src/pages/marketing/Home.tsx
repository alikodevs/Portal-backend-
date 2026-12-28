import { ButtonLink, Container } from "@/components/marketing/ui";
import { OrangeHero } from "@/components/marketing/Layout";
import {
  BothSides, FiveTools, MatterFlow, OrangeBand, PracticeShowcase, PracticeTiles, PricingCards, SecurityPanel, SetupTimeline, SyncDuo,
} from "@/components/marketing/sections";
import { H2, Lede } from "@/components/marketing/ui";
import { countWord, useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

export default function Home() {
  const { home, site, founding, practiceAreas } = useSite();
  useSeo(`${site.name} · Law firm software with a client portal, for every practice area`,
    `Booking, intake, case boards for ${countWord(practiceAreas.length)} practice areas, a client portal and billing in one place. Your firm and your clients work from the same case.`);
  // Break the headline after its first two sentences, as in the design ("One case. Two sides." / "No chasing.").
  const parts = home.heroTitle.match(/[^.!?]+[.!?]?/g)?.map((x) => x.trim()) ?? [home.heroTitle];
  const headline = parts.length >= 3 ? <>{parts.slice(0, 2).join(" ")}<br />{parts.slice(2).join(" ")}</> : home.heroTitle;
  return (
    <>
      <OrangeHero floor={260}>
        <Container className="pb-10 pt-14 text-center md:pt-[70px]">
          <h1 className="pp-display mx-auto max-w-[1100px] text-[44px] leading-[.95] tracking-[-0.045em] sm:text-[56px] md:text-[84px] lg:text-[104px]">
            {headline}
          </h1>
          <p className="mx-auto mb-8 mt-6 max-w-[640px] text-[18px] font-medium leading-relaxed text-pp-brown md:text-[20px]">
            {home.heroLede}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink to={PATHS.demo}>Book a 20-minute demo</ButtonLink>
            <ButtonLink to={PATHS.product} variant="glass">See how it works</ButtonLink>
          </div>
        </Container>
        <Container className="pb-4 pt-10 md:pt-16">
          <SyncDuo />
        </Container>
      </OrangeHero>
      <BothSides />
      <MatterFlow />
      <PracticeShowcase />
      <PracticeTiles />
      <FiveTools />
      <SetupTimeline />
      <SecurityPanel />
      <section className="mt-20 bg-pp-navy py-20 text-white md:mt-[130px] md:py-[110px]">
        <Container className="grid items-center gap-8 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.16em] text-pp-amber">Sales partner programme</p>
            <h2 className="pp-display mt-3 max-w-[760px] text-[38px] leading-tight md:text-[54px]">Help more firms run every case in one place.</h2>
            <p className="mt-4 max-w-[650px] text-[17px] leading-relaxed text-pp-mist md:text-[19px]">
              Refer law firms to SerawitLaw, track your referrals and earn commissions. Apply in minutes and get access after platform administrator approval.
            </p>
          </div>
          <ButtonLink to={PATHS.salesRegister} variant="orange">Become a sales partner</ButtonLink>
        </Container>
      </section>
      <section className="mt-20 bg-pp-peach py-20 md:mt-[130px] md:py-[110px]">
        <Container>
          <H2>{home.pricingTitle}</H2>
          <Lede>{home.pricingLede}</Lede>
          <PricingCards showToggle={false} />
        </Container>
      </section>
      <OrangeBand
        title={home.closingTitle}
        text={founding.enabled && founding.remaining > 0 ? `${founding.remaining} of ${founding.places} founding places left: ${founding.line}` : "See it with your own matters in a 20-minute demo."}
        primary={founding.enabled && founding.remaining > 0 ? ["Claim a founding place", `${PATHS.demo}?plan=founding`] : ["Book a 20-minute demo", PATHS.demo]}
        secondary={founding.enabled && founding.remaining > 0 ? ["Book a 20-minute demo", PATHS.demo] : undefined}
        flush
      />
    </>
  );
}
