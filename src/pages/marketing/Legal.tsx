import { Container } from "@/components/marketing/ui";
import { OrangeHero } from "@/components/marketing/Layout";
import { useSeo } from "@/lib/marketing/seo";
import { useSite } from "@/lib/marketing/site";

/** Text is managed in the admin dashboard (Website → Terms and privacy). Have counsel review changes. */
export default function Legal({ kind }: { kind: "terms" | "privacy" }) {
  const { legal, site } = useSite();
  const title = kind === "terms" ? "Terms of service" : "Privacy policy";
  useSeo(`${title} · ${site.name}`, `${site.name} ${title.toLowerCase()}.`);
  const doc = legal[kind];
  const sections = kind === "privacy" && site.contactEmail ? [...doc.sections, { h: "Contact", p: `Questions about privacy? Email ${site.contactEmail}.` }] : doc.sections;
  return (
    <>
      <OrangeHero>
        <Container className="pb-16 pt-14">
          <p className="mb-4 text-sm font-bold">Legal</p>
          <h1 className="pp-display text-[40px] md:text-[60px]">{title}</h1>
          <p className="mt-4 font-medium text-pp-brown">Last updated {doc.updated}</p>
        </Container>
      </OrangeHero>
      <Container className="py-16 md:py-24">
        <div className="max-w-[760px] space-y-10">
          {sections.map(({ h, p }) => (
            <section key={h}>
              <h2 className="text-[22px] font-extrabold tracking-tight">{h}</h2>
              <p className="mt-3 whitespace-pre-line text-[16.5px] leading-[1.75] text-pp-sub">{p}</p>
            </section>
          ))}
        </div>
      </Container>
    </>
  );
}
