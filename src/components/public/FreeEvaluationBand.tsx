import { Link } from "react-router-dom";
import { ArrowRight, Phone, ShieldCheck, Clock3, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FIRM_INFO } from "@/lib/constants";
import Reveal from "./Reveal";

const assurances = [
  { icon: ShieldCheck, text: "No fee unless we win your injury case" },
  { icon: Clock3, text: "Response within one business day" },
  { icon: MessageSquare, text: "Consultation in plain language" },
];

/**
 * High-contrast conversion band — the primary "free case evaluation" moment
 * placed directly after the service directory.
 */
const FreeEvaluationBand = () => {
  const tel = FIRM_INFO.locations[0].phone.replace(/\D/g, "");

  return (
    <section className="relative isolate overflow-hidden bg-primary py-16 lg:py-20">
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 top-0 h-72 w-72 rounded-full bg-accent/20 blur-3xl" />
        <div className="absolute -right-16 bottom-0 h-72 w-72 rounded-full bg-highlight/15 blur-3xl" />
      </div>

      <div className="container relative">
        <div className="grid gap-10 lg:grid-cols-5 lg:items-center">
          <Reveal from="left" className="lg:col-span-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-accent mb-3">
              Free Case Evaluation
            </p>
            <h2 className="font-display text-3xl font-semibold text-primary-foreground md:text-4xl">
              Tell us what happened. We'll tell you where you stand.
            </h2>
            <p className="mt-4 max-w-xl text-primary-foreground/80 md:text-lg">
              Every case starts with an honest conversation — no pressure, no
              obligation, and no cost to find out your options.
            </p>

            <ul className="mt-7 grid gap-3 sm:grid-cols-3">
              {assurances.map((item) => (
                <li
                  key={item.text}
                  className="flex items-start gap-2.5 rounded-lg border border-primary-foreground/15 bg-primary-foreground/[0.06] p-3.5 text-sm text-primary-foreground/85 transition-colors hover:border-accent/40"
                >
                  <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  {item.text}
                </li>
              ))}
            </ul>
          </Reveal>

          <Reveal from="right" delay={120} className="lg:col-span-2">
            <div className="rounded-xl border border-primary-foreground/15 bg-primary-foreground/[0.07] p-7 backdrop-blur-sm">
              <div className="font-display text-lg font-semibold text-primary-foreground">
                Speak with Attorney Abebe
              </div>
              <p className="mt-2 text-sm text-primary-foreground/75">
                Book online in under two minutes, or call the office directly.
              </p>

              <div className="mt-6 space-y-3">
                <Link to="/book" className="block">
                  <Button
                    size="lg"
                    className="w-full font-semibold bg-accent text-accent-foreground shadow-gold transition-transform hover:-translate-y-0.5 hover:bg-accent/90"
                  >
                    Start Free Evaluation
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
                <a href={`tel:${tel}`} className="block">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full font-semibold border-primary-foreground/30 bg-transparent text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                  >
                    <Phone className="mr-2 h-4 w-4 text-accent" />
                    {FIRM_INFO.locations[0].phone}
                  </Button>
                </a>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
};

export default FreeEvaluationBand;
