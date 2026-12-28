import {
  Scale,
  Award,
  Target,
  Heart,
  Shield,
  GraduationCap,
  MapPin,
} from "lucide-react";
import { ATTORNEY_INFO } from "@/lib/constants";
import { useTenant } from "@/contexts/TenantContext";
import attorneyProfile from "@/assets/attorney-profile.jpg";

const values = [
  {
    icon: Scale,
    title: "Justice",
    description:
      "We fight tirelessly for your rights and ensure every client receives fair representation.",
    iconBg: "bg-accent/15 text-accent",
    cardBg: "bg-accent/[0.05] border-accent/20 hover:border-accent/50",
  },
  {
    icon: Heart,
    title: "Compassion",
    description:
      "We understand the emotional weight of legal matters and treat every client with empathy.",
    iconBg: "bg-purple/15 text-purple",
    cardBg: "bg-purple/[0.05] border-purple/20 hover:border-purple/50",
  },
  {
    icon: Shield,
    title: "Integrity",
    description:
      "Honesty and transparency guide every interaction. We tell you what you need to hear.",
    iconBg: "bg-highlight/15 text-highlight",
    cardBg: "bg-highlight/[0.05] border-highlight/20 hover:border-highlight/50",
  },
  {
    icon: Target,
    title: "Excellence",
    description:
      "We hold ourselves to the highest professional standards in every case we accept.",
    iconBg: "bg-info/15 text-info",
    cardBg: "bg-info/[0.05] border-info/20 hover:border-info/50",
  },
];

const AboutPage = () => {
  const { branding } = useTenant();

  const bioParagraphs = (branding.bio || ATTORNEY_INFO.bio).split(/\n\n+/).filter(Boolean);
  const locationSummary =
    branding.locations
      .map((l) => `${l.city}, ${l.state}`)
      .filter(Boolean)
      .join(" & ") || "Washington & New York";

  return (
    <div className="flex flex-col">
      {/* Hero */}
      <section className="relative pt-32 pb-16 lg:pt-40 lg:pb-20 bg-primary">
        <div className="container relative">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              About the Firm
            </p>
            <h1 className="font-display text-4xl font-semibold text-primary-foreground md:text-5xl lg:text-6xl mb-5">
              {branding.firm_name}
            </h1>
            <p className="text-lg text-primary-foreground/80 max-w-2xl">
              {branding.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* Attorney Profile */}
      <section className="py-20 lg:py-24 bg-background">
        <div className="container">
          <div className="grid gap-12 lg:grid-cols-5 lg:items-start">
            <div className="lg:col-span-3 order-2 lg:order-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
                Meet Your Attorney
              </p>
              <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl mb-6">
                Attorney {branding.attorney_name}
              </h2>

              <div className="space-y-4 text-muted-foreground leading-relaxed">
                {bioParagraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            </div>

            <div className="lg:col-span-2 order-1 lg:order-2">
              <div className="overflow-hidden rounded-lg shadow-md ring-1 ring-border bg-card">
                <img
                  src={attorneyProfile}
                  alt={`${branding.attorney_name}, ${branding.title}`}
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="mt-4 rounded-md border border-accent/20 bg-accent/[0.05] p-5">
                <div className="font-display text-base font-semibold text-foreground">
                  {branding.attorney_name}
                </div>
                <div className="text-sm text-muted-foreground mb-3">
                  {branding.title}
                  {branding.credentials ? `, ${branding.credentials}` : ""}
                </div>
                <div className="space-y-1.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="h-3.5 w-3.5 text-accent shrink-0" />
                    <span>{branding.credentials || "Licensed Attorney"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-accent shrink-0" />
                    <span>{locationSummary}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="py-20 lg:py-24 bg-secondary/40">
        <div className="container">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              Core Principles
            </p>
            <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              Values that guide our practice
            </h2>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((v) => (
              <div
                key={v.title}
                className={`rounded-lg border p-6 transition-all ${v.cardBg}`}
              >
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-lg mb-4 ${v.iconBg}`}
                >
                  <v.icon className="h-6 w-6" />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground mb-2">
                  {v.title}
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {v.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bar Associations */}
      <section className="py-20 lg:py-24 bg-background">
        <div className="container">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              Professional Memberships
            </p>
            <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
              Bar Admissions &amp; Associations
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {branding.bar_associations.map((assoc) => (
              <div
                key={assoc}
                className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 shadow-sm"
              >
                <Award className="h-5 w-5 text-accent shrink-0" />
                <span className="text-sm font-medium text-foreground">
                  {assoc}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};

export default AboutPage;
