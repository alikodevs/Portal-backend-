import { ButtonLink, Container, H2, Lede } from "@/components/marketing/ui";
import { PageHero } from "@/components/marketing/Layout";
import { CtaCard, SetupTimeline } from "@/components/marketing/sections";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";
import { useSite } from "@/lib/marketing/site";

export default function About() {
  const { pages, site, founding } = useSite();
  useSeo(`About · ${site.name}`, `${site.name} is law firm software built in ${site.city.split(",")[0]} alongside a working law firm.`);
  const openPlaces = founding.enabled && founding.remaining > 0;
  return (
    <>
      <PageHero crumb="About" title={pages.about.title} center lede={pages.about.lede} actions={<ButtonLink to={PATHS.demo}>Book a 20-minute demo</ButtonLink>} />
      {pages.aboutValues.length > 0 && (
        <section className="pt-20 md:pt-[110px]">
          <Container>
            <H2>What we believe</H2>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {pages.aboutValues.map((v) => (
                <div key={v.title} className="rounded-pp-card border border-pp-line bg-pp-cream p-7">
                  <h3 className="text-xl font-bold">{v.title}</h3>
                  <p className="mt-3 text-[15.5px] leading-relaxed text-pp-sub">{v.text}</p>
                </div>
              ))}
            </div>
          </Container>
        </section>
      )}
      <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>Starting in {site.city.split(",")[0]}</H2>
          <Lede>{pages.aboutStory}</Lede>
        </Container>
      </section>
      <SetupTimeline />
      {openPlaces
        ? <CtaCard title="Become a founding firm." text={founding.line} cta={["Claim a founding place", `${PATHS.demo}?plan=founding`]} />
        : <CtaCard title="See it with your own matters." text="A 20-minute demo, set up for your practice areas." cta={["Book a demo", PATHS.demo]} />}
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
