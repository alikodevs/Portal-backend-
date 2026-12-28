import { Link } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Shield,
  Users,
  Award,
  Scale,
  CheckCircle,
  Clock,
  FileCheck,
  Car,
  Phone,
  Mail,
  MapPin,
  Quote,
  Star,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DISCLAIMERS, FIRM_INFO, ATTORNEY_INFO } from "@/lib/constants";
import attorneyProfile from "@/assets/attorney-profile.jpg";
import heroVideoAsset from "@/assets/hero-video.mp4.asset.json";
import heroImage from "@/assets/hero-bg.jpg";
import Reveal from "@/components/public/Reveal";
import ServiceDirectory from "@/components/public/ServiceDirectory";
import FreeEvaluationBand from "@/components/public/FreeEvaluationBand";

const stats = [
  { value: `${ATTORNEY_INFO.yearsExperience}+`, label: "Years of Practice" },
  { value: "WA & NY", label: "Bar Admissions" },
  { value: "AILA", label: "Member" },
  { value: "LL.M", label: "Master of Laws" },
];

const features = [
  {
    icon: Shield,
    title: "Confidential & Secure",
    description:
      "Encrypted client portal for documents, messaging, and case progress — available 24/7.",
    tone: "navy",
  },
  {
    icon: Clock,
    title: "Direct Attorney Access",
    description:
      "You communicate directly with Our Legal Team — no handoffs to junior staff.",
    tone: "gold",
  },
  {
    icon: FileCheck,
    title: "Meticulous Filings",
    description:
      "USCIS petitions and personal injury claims prepared with precision and care.",
    tone: "teal",
  },
  {
    icon: Users,
    title: "Client-Centered",
    description:
      "Clear timelines, plain-language explanations, and a process built around you.",
    tone: "purple",
  },
] as const;

const featureToneStyles: Record<string, string> = {
  navy: "bg-primary/10 text-primary ring-1 ring-primary/15",
  gold: "bg-accent/20 text-accent-foreground ring-1 ring-accent/30",
  teal: "bg-highlight/15 text-highlight ring-1 ring-highlight/25",
  purple: "bg-purple/15 text-purple ring-1 ring-purple/25",
};

const featureHoverBorder: Record<string, string> = {
  navy: "hover:border-primary/40",
  gold: "hover:border-accent/50",
  teal: "hover:border-highlight/40",
  purple: "hover:border-purple/40",
};

// Soft tinted card backgrounds — quiet washes that hint at the content theme
const featureCardBg: Record<string, string> = {
  navy: "bg-primary/[0.04] border-primary/15",
  gold: "bg-accent/[0.06] border-accent/20",
  teal: "bg-highlight/[0.05] border-highlight/20",
  purple: "bg-purple/[0.05] border-purple/20",
};

const practiceAreas = [
  {
    id: "personal-injury",
    icon: Car,
    title: "Personal Injury",
    description:
      "Auto accidents, medical malpractice, work injuries, and other negligence claims. We pursue full and fair compensation.",
    items: ["Auto accidents", "Medical mistakes", "Work injury", "Slip & fall"],
    accentClass: "text-accent",
    iconBg: "bg-accent/15 text-accent",
    hoverBorder: "hover:border-accent/60",
    glow: "group-hover:shadow-[0_20px_40px_-15px_hsl(var(--accent)/0.45)]",
    bar: "bg-gradient-to-r from-accent via-accent/70 to-warning",
    cardBg: "bg-gradient-to-br from-accent/[0.06] via-card to-warning/[0.04] border-accent/20",
  },
  {
    id: "immigration",
    icon: Scale,
    title: "Immigration Law",
    description:
      "Family- and employment-based petitions, asylum, status changes, and removal defense — handled end-to-end.",
    items: ["Family petitions", "Green Card", "Asylum", "Citizenship"],
    accentClass: "text-highlight",
    iconBg: "bg-highlight/15 text-highlight",
    hoverBorder: "hover:border-highlight/60",
    glow: "group-hover:shadow-[0_20px_40px_-15px_hsl(var(--highlight)/0.45)]",
    bar: "bg-gradient-to-r from-highlight via-highlight/70 to-info",
    cardBg: "bg-gradient-to-br from-highlight/[0.06] via-card to-info/[0.04] border-highlight/20",
  },
  {
    id: "family",
    icon: Users,
    title: "Family Law",
    description:
      "Compassionate counsel for divorce, custody, paternity, and child support — protecting what matters most.",
    items: ["Divorce", "Child custody", "Paternity", "Child support"],
    accentClass: "text-purple",
    iconBg: "bg-purple/15 text-purple",
    hoverBorder: "hover:border-purple/60",
    glow: "group-hover:shadow-[0_20px_40px_-15px_hsl(var(--purple)/0.45)]",
    bar: "bg-gradient-to-r from-purple via-purple/70 to-accent",
    cardBg: "bg-gradient-to-br from-purple/[0.06] via-card to-accent/[0.04] border-purple/20",
  },
];

const process = [
  {
    step: "01",
    title: "Free Consultation",
    description:
      "We listen to your situation, explain your options, and discuss next steps — no obligation.",
    tone: "text-accent",
    cardBg: "bg-accent/[0.05] border-accent/20 hover:border-accent/50",
  },
  {
    step: "02",
    title: "Strategy & Engagement",
    description:
      "If we're the right fit, we lay out a clear strategy, timeline, and fee structure in writing.",
    tone: "text-highlight",
    cardBg: "bg-highlight/[0.05] border-highlight/20 hover:border-highlight/50",
  },
  {
    step: "03",
    title: "Document Collection",
    description:
      "Upload everything securely through your client portal. We tell you exactly what's needed.",
    tone: "text-info",
    cardBg: "bg-info/[0.05] border-info/20 hover:border-info/50",
  },
  {
    step: "04",
    title: "Filing & Representation",
    description:
      "We prepare, file, and advocate on your behalf — keeping you informed at every milestone.",
    tone: "text-purple",
    cardBg: "bg-purple/[0.05] border-purple/20 hover:border-purple/50",
  },
];

const testimonials = [
  {
    name: "M. Tesfaye",
    location: "Seattle, WA",
    role: "Immigration — Green Card",
    rating: 5,
    content:
      "Mr. Abebe handled my green card case with the utmost professionalism. He kept me informed every step of the way and treated my family like his own. We finally have peace of mind.",
    initials: "MT",
    cardBg: "bg-gradient-to-br from-accent/[0.07] via-card to-accent/[0.02] border-accent/20",
    ring: "ring-accent/40",
    badge: "bg-accent/15 text-accent-foreground",
  },
  {
    name: "J. Rodriguez",
    location: "New York, NY",
    role: "Personal Injury — Auto Accident",
    rating: 5,
    content:
      "After my car accident, I was overwhelmed. The firm fought hard and helped me get the compensation I deserved. Compassionate, thorough, and relentless when it mattered.",
    initials: "JR",
    cardBg: "bg-gradient-to-br from-highlight/[0.07] via-card to-highlight/[0.02] border-highlight/20",
    ring: "ring-highlight/40",
    badge: "bg-highlight/15 text-highlight",
  },
  {
    name: "S. Bekele",
    location: "Tacoma, WA",
    role: "Family Law — Divorce",
    rating: 5,
    content:
      "Compassionate and incredibly knowledgeable. They guided me through a difficult divorce with clarity and care. I never felt like just another case file.",
    initials: "SB",
    cardBg: "bg-gradient-to-br from-purple/[0.07] via-card to-purple/[0.02] border-purple/20",
    ring: "ring-purple/40",
    badge: "bg-purple/15 text-purple",
  },
  {
    name: "A. Johnson",
    location: "Bellevue, WA",
    role: "Immigration — Citizenship",
    rating: 5,
    content:
      "From the first consultation to my naturalization ceremony, every detail was handled flawlessly. I cannot recommend Attorney Abebe enough — truly outstanding counsel.",
    initials: "AJ",
    cardBg: "bg-gradient-to-br from-info/[0.07] via-card to-info/[0.02] border-info/20",
    ring: "ring-info/40",
    badge: "bg-info/15 text-info",
  },
];

const HomePage = () => {
  const heroVideoUrl = (heroVideoAsset as { url: string }).url;

  // Testimonial carousel state
  const [activeIdx, setActiveIdx] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveIdx((i) => (i + 1) % testimonials.length);
    }, 6000);
    return () => clearInterval(id);
  }, []);

  const scrollTo = (idx: number) => {
    const el = trackRef.current;
    if (!el) return;
    const card = el.children[idx] as HTMLElement | undefined;
    if (card) {
      el.scrollTo({ left: card.offsetLeft - 16, behavior: "smooth" });
    }
    setActiveIdx(idx);
  };

  return (
    <div className="flex flex-col">
      {/* Hero with background video */}
      <section className="relative isolate overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <video
            src={heroVideoUrl}
            poster={heroImage}
            autoPlay
            loop
            muted
            playsInline
            preload="auto"
            className="h-full w-full object-cover"
          />
          {/* Cinematic gradient overlays — lighter so the office is clearly visible */}
          <div className="absolute inset-0 bg-gradient-to-r from-primary/85 via-primary/55 to-primary/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/70 via-primary/10 to-transparent" />
          {/* Subtle accent glow */}
          <div className="absolute -top-32 -left-32 h-96 w-96 rounded-full bg-accent/15 blur-3xl" />
          <div className="absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-highlight/10 blur-3xl" />
        </div>

        <div className="container relative pt-32 pb-20 lg:pt-40 lg:pb-28">
          <div className="max-w-3xl animate-fade-in">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary-foreground/20 bg-primary-foreground/5 px-4 py-1.5 text-xs font-medium uppercase tracking-wider text-primary-foreground/90 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
              Licensed in Washington & New York
            </div>

            <h1 className="font-display text-4xl font-semibold leading-[1.1] text-primary-foreground md:text-5xl lg:text-6xl">
              Trusted legal counsel for
              <span className="block bg-gradient-to-r from-accent via-warning to-accent bg-clip-text text-transparent">
                immigration & injury claims
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base text-primary-foreground/85 md:text-lg">
             Our firm represents individuals and families
              across Washington and New York with personal attention, clear
              communication, and serious advocacy.
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/book">
                <Button
                  size="lg"
                  className="font-semibold bg-accent text-accent-foreground hover:bg-accent/90 shadow-gold transition-transform hover:-translate-y-0.5"
                >
                  Book Free Consultation
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/practice-areas">
                <Button
                  size="lg"
                  variant="outline"
                  className="font-semibold border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground backdrop-blur-sm"
                >
                  Our Services
                </Button>
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-primary-foreground/85">
              <a
                href={`tel:${FIRM_INFO.locations[0].phone.replace(/\D/g, "")}`}
                className="inline-flex items-center gap-2 hover:text-accent transition-colors"
              >
                <Phone className="h-4 w-4 text-accent" />
                {FIRM_INFO.locations[0].phone}
              </a>
              <a
                href={`mailto:${FIRM_INFO.email}`}
                className="inline-flex items-center gap-2 hover:text-accent transition-colors"
              >
                <Mail className="h-4 w-4 text-accent" />
                {FIRM_INFO.email}
              </a>
            </div>
          </div>
        </div>

        {/* Stats strip */}
        <div className="border-t border-primary-foreground/10 bg-primary/50 backdrop-blur-md">
          <div className="container py-6">
            <dl className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {stats.map((stat, i) => (
                <div
                  key={stat.label}
                  className="text-center md:text-left transition-transform hover:-translate-y-0.5"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <dt className="text-xs uppercase tracking-wider text-primary-foreground/60">
                    {stat.label}
                  </dt>
                  <dd className="mt-1 font-display text-2xl font-semibold text-primary-foreground md:text-3xl">
                    {stat.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* Practice Areas */}
      <section className="py-20 lg:py-24 bg-background">
        <div className="container">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              Practice Areas
            </p>
            <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              Focused expertise across three core practices
            </h2>
            <p className="mt-4 text-muted-foreground md:text-lg">
              We provide full-fledged legal representation on car accidents, personal
              injury, medical mistakes, immigration, and family law.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {practiceAreas.map((area, areaIdx) => {
              const Icon = area.icon;
              return (
                <Reveal key={area.id} delay={areaIdx * 110} className="h-full">
                <Link
                  to={`/practice-areas#${area.id}`}
                  className="group block h-full"
                >
                  <Card
                    className={`relative h-full overflow-hidden border ${area.cardBg} ${area.hoverBorder} transition-all duration-300 hover:-translate-y-1 ${area.glow}`}
                  >
                    {/* Top color bar */}
                    <div className={`h-1 w-full ${area.bar}`} />
                    <CardContent className="p-7">
                      <div
                        className={`mb-5 inline-flex h-12 w-12 items-center justify-center rounded-lg ${area.iconBg} transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}
                      >
                        <Icon className="h-6 w-6" />
                      </div>
                      <h3 className="font-display text-xl font-semibold text-foreground mb-2">
                        {area.title}
                      </h3>
                      <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
                        {area.description}
                      </p>
                      <ul className="space-y-1.5 mb-6">
                        {area.items.map((item) => (
                          <li
                            key={item}
                            className="flex items-center gap-2 text-sm text-foreground/80"
                          >
                            <CheckCircle
                              className={`h-3.5 w-3.5 shrink-0 ${area.accentClass}`}
                            />
                            {item}
                          </li>
                        ))}
                      </ul>
                      <span
                        className={`inline-flex items-center text-sm font-semibold ${area.accentClass}`}
                      >
                        Learn more
                        <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </CardContent>
                  </Card>
                </Link>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {/* Service directory */}
      <ServiceDirectory />

      {/* Free case evaluation band */}
      <FreeEvaluationBand />


      {/* Attorney */}
      <section className="py-20 lg:py-24 bg-secondary/40">
        <div className="container">
          <div className="grid gap-12 lg:grid-cols-5 lg:items-center">
            <div className="lg:col-span-2">
              <div className="relative">
                <div className="absolute -inset-3 rounded-2xl bg-gradient-to-br from-accent/30 via-highlight/20 to-purple/20 blur-2xl opacity-60" />
                <div className="relative overflow-hidden rounded-lg shadow-md ring-1 ring-border bg-card">
                  <img
                    src={attorneyProfile}
                    alt="Our Legal Team, Attorney at Law"
                    className="w-full h-auto object-cover transition-transform duration-700 hover:scale-105"
                  />
                </div>
                <div className="absolute -bottom-4 -right-4 hidden md:block bg-card border border-border rounded-md px-5 py-3 shadow-lg">
                  <div className="font-display text-base font-semibold text-foreground">
                    Our Legal Team
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Attorney at Law, LL.M
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                Meet Your Attorney
              </p>
              <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl mb-5">
                Two decades of legal experience, in your corner
              </h2>
              <div className="space-y-4 text-muted-foreground leading-relaxed">
                <p>
                  Mr. Abebe has been in the legal profession since 2004. He began
                  by teaching law for three years before earning a full
                  scholarship to the University of San Francisco School of Law,
                  where he completed his Master of Laws (LL.M) in 2008.
                </p>
                <p>
                  He is admitted to practice in the states of Washington and New
                  York and is a member of the Washington State Bar Association,
                  the New York State Bar Association, and the American
                  Immigration Lawyers Association.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap gap-2">
                {FIRM_INFO.barAssociations.map((assoc) => (
                  <span
                    key={assoc}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground/80 transition-colors hover:border-accent/50 hover:text-foreground"
                  >
                    <Award className="h-3.5 w-3.5 text-accent" />
                    {assoc}
                  </span>
                ))}
              </div>

              <div className="mt-8">
                <Link to="/about">
                  <Button variant="outline" size="lg" className="font-semibold">
                    Read Full Profile
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-20 lg:py-24 bg-background">
        <div className="container">
          <div className="grid gap-12 lg:grid-cols-2 lg:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                Why Choose Us
              </p>
              <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl mb-5">
                Serious advocacy. Personal attention.
              </h2>
              <p className="text-muted-foreground md:text-lg leading-relaxed mb-8">
                With over {ATTORNEY_INFO.yearsExperience} years of legal
                experience and admission to practice in both Washington and New
                York, we combine expertise with the kind of personalized service
                you'd expect from a small, dedicated firm.
              </p>
              <Link to="/login">
                <Button size="lg" className="font-semibold">
                  Access Client Portal
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              {features.map((feature, featureIdx) => {
                const Icon = feature.icon;
                return (
                  <Reveal key={feature.title} delay={featureIdx * 90} className="h-full">
                  <div
                    className={`group h-full rounded-lg border p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${featureCardBg[feature.tone]} ${featureHoverBorder[feature.tone]}`}
                  >
                    <div
                      className={`mb-3 inline-flex h-10 w-10 items-center justify-center rounded-md transition-transform duration-300 group-hover:scale-110 ${featureToneStyles[feature.tone]}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-semibold text-foreground mb-1.5">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Client Process */}
      <section className="py-20 lg:py-24 bg-secondary/40">
        <div className="container">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              Our Process
            </p>
            <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              A clear path from first call to final resolution
            </h2>
          </div>

          <ol className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {process.map((item, stepIdx) => (
              <li key={item.step} className="h-full">
              <Reveal delay={stepIdx * 100} className="h-full">
                <div
                  className={`group h-full rounded-lg border p-6 transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${item.cardBg}`}
                >
                  <div
                    className={`font-display text-3xl font-semibold ${item.tone} mb-3 transition-transform duration-300 group-hover:scale-110 origin-left`}
                  >
                    {item.step}
                  </div>
                  <h3 className="font-semibold text-foreground mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Testimonials — rich, dynamic */}
      <section className="relative py-20 lg:py-24 bg-background overflow-hidden">
        {/* Decorative background */}
        <div className="absolute inset-0 -z-0 pointer-events-none">
          <div className="absolute top-10 left-1/4 h-72 w-72 rounded-full bg-accent/10 blur-3xl" />
          <div className="absolute bottom-10 right-1/4 h-72 w-72 rounded-full bg-purple/10 blur-3xl" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-96 rounded-full bg-highlight/5 blur-3xl" />
        </div>

        <div className="container relative">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                Client Voices
              </p>
              <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
                Real stories from clients we've stood beside
              </h2>
              <p className="mt-4 text-muted-foreground md:text-lg">
                Trust is earned. Here's what our clients across Washington and
                New York have to say about their experience.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                aria-label="Previous testimonial"
                onClick={() =>
                  scrollTo(
                    (activeIdx - 1 + testimonials.length) % testimonials.length,
                  )
                }
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-all hover:border-accent hover:text-accent hover:-translate-y-0.5"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                aria-label="Next testimonial"
                onClick={() =>
                  scrollTo((activeIdx + 1) % testimonials.length)
                }
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-all hover:border-accent hover:text-accent hover:-translate-y-0.5"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Carousel track */}
          <div
            ref={trackRef}
            className="flex gap-6 overflow-x-auto snap-x snap-mandatory pb-6 -mx-4 px-4 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {testimonials.map((t, i) => (
              <figure
                key={t.name}
                onMouseEnter={() => setActiveIdx(i)}
                className={`group relative snap-start shrink-0 w-[88%] sm:w-[60%] md:w-[45%] lg:w-[32%] rounded-2xl border ${t.cardBg} p-7 transition-all duration-500 hover:-translate-y-2 hover:shadow-xl ${
                  activeIdx === i
                    ? `ring-2 ${t.ring} shadow-lg`
                    : "ring-1 ring-transparent"
                }`}
              >

                <div className="relative">
                  <div className="flex items-center justify-between mb-5">
                    <Quote className="h-8 w-8 text-accent/70" />
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: t.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="h-4 w-4 fill-accent text-accent"
                        />
                      ))}
                    </div>
                  </div>

                  <blockquote className="text-foreground/90 leading-relaxed text-[15px]">
                    {t.content}
                  </blockquote>

                  <figcaption className="mt-6 pt-5 border-t border-border/70 flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary/80 text-primary-foreground font-semibold text-sm shadow-sm">
                      {t.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-foreground text-sm truncate">
                        {t.name}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {t.location}
                      </div>
                    </div>
                    <span
                      className={`hidden sm:inline-flex shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${t.badge}`}
                    >
                      {t.role.split(" — ")[0]}
                    </span>
                  </figcaption>
                </div>
              </figure>
            ))}
          </div>

          {/* Dots */}
          <div className="mt-6 flex items-center justify-center gap-2">
            {testimonials.map((_, i) => (
              <button
                key={i}
                onClick={() => scrollTo(i)}
                aria-label={`Go to testimonial ${i + 1}`}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  activeIdx === i
                    ? "w-8 bg-accent"
                    : "w-3 bg-border hover:bg-muted-foreground/40"
                }`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Office */}
      <section className="py-20 lg:py-24 bg-secondary/40">
        <div className="container">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                Visit Us
              </p>
              <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl mb-4">
                {FIRM_INFO.locations[0].name}
              </h2>
              <p className="text-muted-foreground mb-6">
                We currently provide services in New York and Washington State.
                Reach out to us by phone or email to schedule a consultation.
              </p>
              <ul className="space-y-3 text-sm">
                <li className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 mt-0.5 text-accent shrink-0" />
                  <span className="text-foreground/90">
                    {FIRM_INFO.locations[0].address}
                    <br />
                    {FIRM_INFO.locations[0].city},{" "}
                    {FIRM_INFO.locations[0].state}{" "}
                    {FIRM_INFO.locations[0].zip}
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-accent shrink-0" />
                  <span className="text-foreground/90">
                    Mobile: {FIRM_INFO.locations[0].phone}
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="h-4 w-4 text-highlight shrink-0" />
                  <span className="text-foreground/90">
                    Office: {FIRM_INFO.locations[0].officePhone}
                  </span>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="h-4 w-4 text-purple shrink-0" />
                  <span className="text-foreground/90">{FIRM_INFO.email}</span>
                </li>
              </ul>
            </div>

            <div className="rounded-lg overflow-hidden border border-border shadow-sm">
              <iframe
                title="Office location map"
                src="https://www.openstreetmap.org/export/embed.html?bbox=-122.3134%2C47.6585%2C-122.3034%2C47.6685&layer=mapnik&marker=47.6635%2C-122.3084"
                className="w-full h-[320px] lg:h-[380px] border-0"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative py-20 lg:py-24 bg-primary overflow-hidden">
        <div className="absolute inset-0 -z-0 pointer-events-none">
          <div className="absolute -top-20 left-1/4 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
          <div className="absolute -bottom-20 right-1/4 h-72 w-72 rounded-full bg-highlight/15 blur-3xl" />
        </div>
        <div className="container relative text-center max-w-3xl">
          <h2 className="font-display text-3xl font-semibold text-primary-foreground md:text-4xl lg:text-5xl mb-5">
            Ready to discuss your case?
          </h2>
          <p className="text-primary-foreground/80 md:text-lg mb-8">
            Schedule a free consultation with Our Legal Team. We'll
            review your situation and provide honest guidance on your options.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/book">
              <Button
                size="lg"
                className="font-semibold bg-accent text-accent-foreground hover:bg-accent/90 shadow-gold transition-transform hover:-translate-y-0.5"
              >
                Book Free Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link to="/contact">
              <Button
                size="lg"
                variant="outline"
                className="font-semibold border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
              >
                Contact Us
              </Button>
            </Link>
          </div>
          <p className="mt-8 text-xs text-primary-foreground/50 max-w-xl mx-auto">
            {DISCLAIMERS.general}
          </p>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
