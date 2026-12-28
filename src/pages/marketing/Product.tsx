import { ButtonLink } from "@/components/marketing/ui";
import { PageHero } from "@/components/marketing/Layout";
import { CtaCard, FeatureRow, PracticeShowcase } from "@/components/marketing/sections";
import { AuditPanel, BookingScreen, Dashboard, DocsPanel, IntakeScreen, InvoicePanel, MessagesPanel } from "@/components/marketing/mocks";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";
import { countWord, useSite } from "@/lib/marketing/site";

export default function Product() {
  const { pages, practiceAreas } = useSite();
  useSeo("Product · Practice Portal", "Case boards, booking, intake, documents, billing, messages, video and roles for law firms, connected in one portal.");
  return (
    <>
      <PageHero crumb="Product" title={pages.product.title} center
        lede={pages.product.lede}
        actions={<><ButtonLink to={PATHS.demo}>Book a 20-minute demo</ButtonLink><ButtonLink to={PATHS.pricing} variant="glass">See pricing</ButtonLink></>} />
      <PracticeShowcase band={false} title="One board per practice." lede="Switch practice and the stages, sample matters and intake switch with it." />
      <FeatureRow id="boards" title="Case boards for every practice" text="Each practice area has its own board and stages. Drag a matter forward and its deadlines, tasks and documents move with it."
        bullets={[`Default stages for ${countWord(practiceAreas.length)} practice areas`, "Rename, add or reorder stages in Settings", "Filters by attorney, priority and due date"]}
        visual={<Dashboard className="w-full max-w-[640px]" />} />
      <FeatureRow id="booking" reverse title="Booking with payment up front" text="Clients pick a practice area, a time and a format, then pay the consultation fee before they arrive."
        bullets={["Video, phone or in-office consultations", "Your availability, blackout days and buffers", "Fee, cancellation policy and reminders"]} visual={<BookingScreen />} />
      <FeatureRow id="intake" title="Intake that asks the right questions" text="Each practice has its own intake form, so you start the first call already knowing the facts."
        bullets={["Practice-specific questions and uploads", "Answers saved straight into the matter", "No retyping from email or paper"]} visual={<IntakeScreen />} />
      <FeatureRow id="documents" reverse title="Documents in the right place" text="Request a document and the client uploads it from their phone, straight into the matter."
        bullets={["Requests with due dates and reminders", "Review, approve or ask again", "Every version kept"]} visual={<DocsPanel />} />
      <FeatureRow id="billing" title="Billing tied to each matter" text="Invoice consultations, flat fees and filing costs, and get paid online."
        bullets={["Card payments through Stripe", "Payment status on every matter", "Receipts sent automatically"]} visual={<InvoicePanel />} />
      <FeatureRow id="messages" reverse title="Messages and video in one thread" text="Conversations, meetings and files stay with the case, not in personal inboxes."
        bullets={["Secure messages with clients", "Video consultations from the appointment", "Full history on the matter"]} visual={<MessagesPanel />} />
      <FeatureRow id="roles" title="Team roles and a full audit log" text="Each person sees only what their role allows, and every change is recorded."
        bullets={["Owner, attorney, staff and client roles", "Permissions per role", "Audit log of changes on every matter"]} visual={<AuditPanel />} />
      <CtaCard title="See it with your own matters." text="A 20-minute demo, set up for your practice areas." cta={["Book a demo", PATHS.demo]} />
      <div className="h-20 md:h-[110px]" />
    </>
  );
}
