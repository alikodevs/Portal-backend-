import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Baby,
  Briefcase,
  Car,
  FileStack,
  Gavel,
  Globe,
  Heart,
  HeartHandshake,
  Landmark,
  PackageX,
  PersonStanding,
  Plane,
  ShieldAlert,
  Stethoscope,
  TrendingUp,
  Users,
  type LucideIcon,
} from "lucide-react";
import { PRACTICE_AREAS } from "@/lib/constants";
import Reveal from "./Reveal";

const areaIcons: Record<string, LucideIcon> = {
  "personal-injury": Car,
  immigration: Globe,
  family: Users,
};

/** Keyword → icon so every service gets its own visual, not just a text row. */
const serviceIconRules: Array<[RegExp, LucideIcon]> = [
  [/auto|car/i, Car],
  [/medical|malpractice/i, Stethoscope],
  [/work|occupational/i, Briefcase],
  [/slip|fall/i, PersonStanding],
  [/product/i, PackageX],
  [/assault/i, ShieldAlert],
  [/family based|spouse|fianc/i, HeartHandshake],
  [/employment based/i, Briefcase],
  [/adoption/i, Baby],
  [/asylum/i, ShieldAlert],
  [/change of status|citizenship/i, Plane],
  [/investment/i, TrendingUp],
  [/replacement|document/i, FileStack],
  [/divorce/i, Gavel],
  [/paternity/i, Baby],
  [/custody/i, Heart],
  [/support/i, Landmark],
];

const iconFor = (service: string): LucideIcon =>
  serviceIconRules.find(([re]) => re.test(service))?.[1] ?? Landmark;

const tones: Record<
  string,
  { card: string; tile: string; icon: string; rule: string; label: string }
> = {
  "personal-injury": {
    card: "bg-accent/[0.05] border-accent/20 hover:border-accent/50",
    tile: "bg-accent/[0.07] border-accent/15 hover:bg-accent/[0.14] hover:border-accent/40",
    icon: "bg-accent/15 text-accent",
    rule: "bg-gradient-to-r from-accent to-warning",
    label: "text-accent",
  },
  immigration: {
    card: "bg-highlight/[0.05] border-highlight/20 hover:border-highlight/50",
    tile: "bg-highlight/[0.07] border-highlight/15 hover:bg-highlight/[0.14] hover:border-highlight/40",
    icon: "bg-highlight/15 text-highlight",
    rule: "bg-gradient-to-r from-highlight to-info",
    label: "text-highlight",
  },
  family: {
    card: "bg-purple/[0.05] border-purple/20 hover:border-purple/50",
    tile: "bg-purple/[0.07] border-purple/15 hover:bg-purple/[0.14] hover:border-purple/40",
    icon: "bg-purple/15 text-purple",
    rule: "bg-gradient-to-r from-purple to-accent",
    label: "text-purple",
  },
};

/**
 * Visual service directory — each matter type is an icon tile, so visitors
 * scan symbols instead of reading dense lists.
 */
const ServiceDirectory = () => {
  return (
    <section className="py-20 lg:py-24 bg-background">
      <div className="container">
        <Reveal className="max-w-2xl mb-12">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
            How We Help
          </p>
          <h2 className="font-display text-3xl font-semibold text-foreground md:text-4xl">
            Find your case at a glance
          </h2>
          <p className="mt-4 text-muted-foreground md:text-lg">
            Tap the icon that matches your situation and we'll walk you through
            what comes next.
          </p>
        </Reveal>

        <div className="grid gap-6 lg:grid-cols-3">
          {PRACTICE_AREAS.map((area, i) => {
            const AreaIcon = areaIcons[area.id] ?? Globe;
            const tone = tones[area.id] ?? tones.immigration;
            return (
              <Reveal key={area.id} delay={i * 100} className="h-full">
                <div
                  className={`group flex h-full flex-col overflow-hidden rounded-xl border transition-all duration-300 hover:-translate-y-1 hover:shadow-lg ${tone.card}`}
                >
                  <div className={`h-1 w-full ${tone.rule}`} />
                  <div className="flex flex-1 flex-col p-6 lg:p-7">
                    <div className="flex items-center gap-4">
                      <span
                        className={`inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${tone.icon}`}
                      >
                        <AreaIcon className="h-6 w-6" />
                      </span>
                      <div>
                        <h3 className="font-display text-lg font-semibold text-foreground">
                          {area.title}
                        </h3>
                        <p className="mt-0.5 text-xs uppercase tracking-wider text-muted-foreground">
                          {area.services.length} service areas
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-3 gap-2.5">
                      {area.services.map((service) => {
                        const Icon = iconFor(service);
                        const label = service.split(":")[0];
                        return (
                          <Link
                            key={service}
                            to={`/practice-areas#${area.id}`}
                            title={label}
                            className={`flex flex-col items-center justify-start gap-2 rounded-lg border px-2 py-3 text-center transition-all duration-300 hover:-translate-y-0.5 ${tone.tile}`}
                          >
                            <span
                              className={`inline-flex h-9 w-9 items-center justify-center rounded-md ${tone.icon}`}
                            >
                              <Icon className="h-4 w-4" strokeWidth={1.75} />
                            </span>
                            <span className="text-[11px] font-medium leading-tight text-foreground/90">
                              {label}
                            </span>
                          </Link>
                        );
                      })}
                    </div>

                    <Link
                      to={`/practice-areas#${area.id}`}
                      className={`mt-auto pt-6 inline-flex items-center text-sm font-semibold ${tone.label}`}
                    >
                      Explore {area.title}
                      <ArrowUpRight className="ml-1 h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default ServiceDirectory;
