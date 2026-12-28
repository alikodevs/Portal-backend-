import { ButtonLink, Container, FeatureCard, H2, Lede } from "@/components/marketing/ui";
import { PageHero } from "@/components/marketing/Layout";
import { CtaCard, Faq } from "@/components/marketing/sections";
import { AuditPanel } from "@/components/marketing/mocks";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";
import { iconFor, useSite } from "@/lib/marketing/site";

/**
 * Points and answers come from the admin dashboard (Website → Security points, FAQs).
 * Every claim must stay true of the running system: don't add two-step sign-in,
 * SOC 2 or HIPAA until they're real.
 */
export default function Security() {
  const { pages, security, faqs, site } = useSite();
  useSeo(`Security · ${site.name}`, "Role-based access, audit logs, encrypted connections and data export for law firms handling privileged client information.");
  return (
    <>
      <PageHero crumb="Security" title={pages.security.title} lede={pages.security.lede}
        actions={<><ButtonLink to={`${PATHS.demo}?topic=security`}>Ask for our security overview</ButtonLink><ButtonLink to={PATHS.demo} variant="glass">Book a demo</ButtonLink></>}
        visual={<AuditPanel />} />
      {security.length > 0 && (
        <section className="pt-20 md:pt-[110px]">
          <Container>
            <H2>How client data is protected</H2>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {security.map((p) => <FeatureCard key={p.title} icon={iconFor(p.icon)} title={p.title} text={p.text} />)}
            </div>
          </Container>
        </section>
      )}
      {faqs.security.length > 0 && (
        <section className="mt-20 bg-pp-cream py-20 md:mt-[110px] md:py-[110px]">
          <Container>
            <H2>Questions firms ask</H2>
            <Lede>Send us your firm's security questionnaire and we'll answer it in writing.</Lede>
            <Faq items={faqs.security} />
          </Container>
        </section>
      )}
      <CtaCard title="Need it in writing for your partners?" text="We'll send our security overview and answer your questionnaire." cta={["Ask for the overview", `${PATHS.demo}?topic=security`]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
