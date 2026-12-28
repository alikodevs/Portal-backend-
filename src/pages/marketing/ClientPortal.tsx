import { CalendarCheck, Route, Upload, MessageSquare, Receipt, Video, Eye, FileLock, Bell } from "lucide-react";
import { ButtonLink, Container, FeatureCard, H2, Lede } from "@/components/marketing/ui";
import { PageHero } from "@/components/marketing/Layout";
import { CtaCard, Faq, SyncDuo } from "@/components/marketing/sections";
import { BookingScreen, ClientCaseScreen } from "@/components/marketing/mocks";
import { useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

export default function ClientPortal() {
  const { pages, faqs } = useSite();
  useSeo("Client portal for law firms · Practice Portal", "A client portal where clients book, upload documents, pay and message their attorney. Free client logins on every plan.");
  return (
    <>
      <PageHero crumb="Client portal" title={pages.clientPortal.title}
        lede={pages.clientPortal.lede}
        actions={<><ButtonLink to={PATHS.demo}>Book a 20-minute demo</ButtonLink><ButtonLink to={PATHS.pricing} variant="glass">See pricing</ButtonLink></>}
        visual={<div className="flex gap-5"><BookingScreen /><div className="mt-14 hidden xl:block"><ClientCaseScreen /></div></div>} />
      <section className="pp-orange-bg mt-20 py-20 md:mt-[120px] md:py-[110px]">
        <Container>
          <H2>Your client and your firm, on the same case.</H2>
          <Lede className="font-medium text-pp-brown">Every booking, answer, document and update reaches the other side the moment it happens.</Lede>
          <div className="mt-14"><SyncDuo /></div>
        </Container>
      </section>
      <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>What your clients can do</H2>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <FeatureCard icon={CalendarCheck} title="Book and pay" text="Pick a time, choose video, phone or in person, and pay the consultation fee." />
            <FeatureCard icon={Route} title="Follow their case" text="A plain-language timeline with the next step on top." />
            <FeatureCard icon={Upload} title="Send documents" text="Upload from a phone camera or files, straight to the matter." />
            <FeatureCard icon={MessageSquare} title="Message their attorney" text="Secure messages, saved with the case." />
            <FeatureCard icon={Receipt} title="Pay invoices" text="Pay online by card, with receipts." />
            <FeatureCard icon={Video} title="Join meetings" text="Video consultations open from their appointment." />
          </div>
        </Container>
      </section>
      <section className="mt-20 bg-pp-navy py-20 text-white md:mt-[110px] md:py-[110px]">
        <Container>
          <H2 className="text-white">You stay in control.</H2>
          <Lede className="text-pp-mist">Choose what each client sees, matter by matter.</Lede>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <FeatureCard dark icon={Eye} title="Visible stages" text="Show the client a simpler version of your internal stages." />
            <FeatureCard dark icon={FileLock} title="Private notes" text="Internal notes and documents never reach the client." />
            <FeatureCard dark icon={Bell} title="Notifications" text="Clients hear about the updates you choose, by email." />
          </div>
        </Container>
      </section>
      <section className="pt-20 md:pt-[110px]">
        <Container>
          <H2>Questions clients ask</H2>
          <Faq items={faqs.client} />
        </Container>
      </section>
      <CtaCard title="Give clients the experience your work deserves." text="Client logins are free on every plan." cta={["Book a demo", PATHS.demo]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
