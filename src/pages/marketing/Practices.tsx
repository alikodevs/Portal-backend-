import { Link, useParams } from "react-router-dom";
import { ButtonLink, CheckList, Container, H2, Lede, cx } from "@/components/marketing/ui";
import { PageHero } from "@/components/marketing/Layout";
import { CtaCard, PracticeTiles } from "@/components/marketing/sections";
import { Dashboard, IntakeScreen } from "@/components/marketing/mocks";
import { countWord, findPractice, iconFor, useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";
import NotFound from "./NotFound";

export function PracticeAreas() {
  const { pages, practiceAreas, site } = useSite();
  const n = countWord(practiceAreas.length);
  useSeo(`Practice areas · ${site.name}`, `${practiceAreas.map((p) => p.name).join(", ")}: each with its own stages, intake and checklists.`);
  return (
    <>
      <PageHero crumb="Practice areas" title={pages.practices.title} center
        lede={pages.practices.lede}
        actions={<ButtonLink to={PATHS.demo}>Book a 20-minute demo</ButtonLink>} />
      <PracticeTiles title="Pick a practice to see how it works." lede={`Every plan includes all ${n}. Turn on the ones your firm uses.`} />
      <CtaCard title="Don't see your practice?" text={`Most firms adapt one of the ${n} in a few minutes. Tell us what you need.`} cta={["Talk to us", PATHS.demo]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}

export function PracticeDetail() {
  const { slug } = useParams();
  const { practiceAreas, site } = useSite();
  const p = findPractice(practiceAreas, slug);
  useSeo(p ? `${p.name} case management · ${site.name}` : `Page not found · ${site.name}`,
    p ? `Case boards, intake and client portal for ${p.name.toLowerCase()} firms: ${p.stages.join(", ")}.` : undefined);
  if (!p) return <NotFound />;
  const I = iconFor(p.icon);
  return (
    <>
      <PageHero crumb={`Practice areas / ${p.name}`}
        title={<>{p.name}, from {p.stages[0].toLowerCase()} to {p.stages[p.stages.length - 1].toLowerCase()}.</>}
        lede={`A board with ${p.name.toLowerCase()} stages, intake that asks the right questions and a client portal that shows every step.`}
        actions={<><ButtonLink to={`${PATHS.demo}?practice=${p.slug}`}>Book a demo for {p.name.toLowerCase()}</ButtonLink><ButtonLink to={PATHS.pricing} variant="glass">See pricing</ButtonLink></>}
        visual={<IntakeScreen />} />
      <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>Stages that match how {p.name.toLowerCase()} matters move.</H2>
          <ol className="mt-10 flex flex-wrap items-center gap-2">
            {p.stages.map((s, i) => (
              <li key={s} className="flex items-center gap-2">
                <span className="rounded-full border-[1.5px] border-pp-line bg-pp-cream px-4 py-2 text-[15px] font-bold"><span className="mr-1.5 text-pp-flame">{i + 1}</span>{s}</span>
                {i < p.stages.length - 1 && <span aria-hidden className="h-0.5 w-5 bg-[#E8DED3]" />}
              </li>
            ))}
          </ol>
          <div className="mt-10 rounded-pp-panel border border-pp-line bg-pp-cream p-3 md:p-5"><Dashboard practice={p} /></div>
        </Container>
      </section>
      <section className="pt-20 md:pt-[110px]">
        <Container className="grid gap-5 md:grid-cols-3">
          {([["Common matters", p.cases], ["Intake asks", p.intake], ["Document checklist", p.docs]] as const).map(([t, items], i) => (
            <div key={t} className={cx("rounded-pp-card p-7", i === 1 ? "bg-pp-navy text-white" : "border border-pp-line bg-pp-cream")}>
              <span className="grid h-11 w-11 place-items-center rounded-xl" style={{ background: `${p.color}26` }}><I size={21} color={i === 1 ? "#FEB402" : p.color} aria-hidden /></span>
              <h3 className="mb-4 mt-4 text-xl font-bold">{t}</h3>
              <CheckList items={items} light={i === 1} />
            </div>
          ))}
        </Container>
      </section>
      <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>Other practice areas</H2>
          <Lede>All {countWord(practiceAreas.length)} are included in every plan.</Lede>
          <div className="mt-8 flex flex-wrap gap-2">
            {practiceAreas.filter((x) => x.slug !== p.slug).map((x) => (
              <Link key={x.slug} to={PATHS.practice(x.slug)} className="rounded-full border-[1.5px] border-[#EADFD3] px-4 py-2.5 text-[14.5px] font-bold text-pp-sub hover:border-pp-navy hover:text-pp-navy">{x.name}</Link>
            ))}
          </div>
        </Container>
      </section>
      <CtaCard title={`Run your ${p.name.toLowerCase()} matters here.`} text="A 20-minute demo with your own stages and intake." cta={["Book a demo", `${PATHS.demo}?practice=${p.slug}`]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
