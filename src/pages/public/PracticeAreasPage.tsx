import { Link } from "react-router-dom";
import { ArrowRight, Scale, Users, Car, CheckCircle, Stethoscope, Briefcase, Shield, Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { USCIS_FORMS, FIRM_INFO } from "@/lib/constants";

const personalInjuryServices = [
  {
    title: "Auto Accidents",
    description:
      "If your accident and resulting injuries were caused by the negligence of another person, you may be entitled to compensation for your pain, suffering, and losses including medical bills and lost wages.",
    icon: Car,
    cardBg: "bg-gradient-to-br from-accent/[0.06] via-card to-warning/[0.04] border-accent/20 hover:border-accent/50",
    iconBg: "bg-accent/15 text-accent",
    questions: [
      "What rights and claims do I have?",
      "What can I recover?",
      "Who pays for my medical bills?",
      "Who pays for my wage loss?",
      "What evidence do I need to prove my case?",
    ],
  },
  {
    title: "Medical Mistakes",
    description:
      "If you have been injured by medical malpractice, we can help you determine your options and hold negligent healthcare providers responsible.",
    icon: Stethoscope,
    cardBg: "bg-gradient-to-br from-destructive/[0.05] via-card to-accent/[0.04] border-destructive/20 hover:border-destructive/50",
    iconBg: "bg-destructive/15 text-destructive",
    questions: [
      "Whether you have a valid claim",
      "Whether you are entitled to compensation",
      "What you can do to hold a negligent doctor, nurse, or hospital responsible for wrongdoing",
    ],
  },
  {
    title: "Work Injury or Occupational Disease",
    description:
      "If you get injured while at work or acquired occupational disease because of the nature of your job, you are entitled for compensation no matter who is at fault.",
    icon: Briefcase,
    cardBg: "bg-gradient-to-br from-warning/[0.06] via-card to-accent/[0.04] border-warning/20 hover:border-warning/50",
    iconBg: "bg-warning/15 text-warning",
    points: [
      "You claim your compensation for the substantial amount of your loss of income from the Department of Labor and Industry",
      "We make the process easier for you and let you focus on your recovery",
      "We investigate the existence of a third party to be accountable and help you get the compensation that you fairly deserve",
    ],
  },
  {
    title: "Other Personal Injury Claims",
    description:
      "You may be injured anywhere, anytime. And, as a result you may hurt your body, mind or emotion.",
    icon: Shield,
    cardBg: "bg-gradient-to-br from-info/[0.05] via-card to-accent/[0.04] border-info/20 hover:border-info/50",
    iconBg: "bg-info/15 text-info",
    points: [
      "Slip and fall while walking in a mall",
      "Assault claims",
      "Accidents in buildings",
      "Product defect accidents (product liability)",
    ],
  },
];

const immigrationServices = [
  {
    title: "Family Based Immigration",
    description: "For child, son, daughter, spouse, fiancé, parents & siblings",
    icon: Heart,
    cardBg: "bg-purple/[0.05] border-purple/20 hover:border-purple/50",
    iconBg: "bg-purple/15 text-purple",
  },
  {
    title: "Employment Based Immigration",
    description: "Helping employers file for their employees abroad",
    icon: Briefcase,
    cardBg: "bg-info/[0.05] border-info/20 hover:border-info/50",
    iconBg: "bg-info/15 text-info",
  },
  {
    title: "Immigration Through Adoption",
    description: "The Hague process, the orphan process & others",
    icon: Users,
    cardBg: "bg-highlight/[0.05] border-highlight/20 hover:border-highlight/50",
    iconBg: "bg-highlight/15 text-highlight",
  },
  {
    title: "Asylum Applicants",
    description: "Helping in organizing the applications",
    icon: Shield,
    cardBg: "bg-success/[0.05] border-success/20 hover:border-success/50",
    iconBg: "bg-success/15 text-success",
  },
  {
    title: "Change of Status",
    description: "From Green Card to Citizenship, from Asylee/Refugee status to Green Card, & other status changes",
    icon: Scale,
    cardBg: "bg-accent/[0.05] border-accent/20 hover:border-accent/50",
    iconBg: "bg-accent/15 text-accent",
  },
  {
    title: "Investment Based Immigration",
    description: "Immigrant visa program",
    icon: Briefcase,
    cardBg: "bg-warning/[0.05] border-warning/20 hover:border-warning/50",
    iconBg: "bg-warning/15 text-warning",
  },
  {
    title: "Replacement Requests",
    description: "Lost, stolen or deteriorated immigration documents replacement requests",
    icon: Scale,
    cardBg: "bg-primary/[0.05] border-primary/20 hover:border-primary/40",
    iconBg: "bg-primary/15 text-primary",
  },
];

const familyServices = [
  { title: "Divorce", cardBg: "bg-purple/[0.06] border-purple/20 hover:border-purple/50", iconBg: "bg-purple/15 text-purple" },
  { title: "Paternity", cardBg: "bg-highlight/[0.06] border-highlight/20 hover:border-highlight/50", iconBg: "bg-highlight/15 text-highlight" },
  { title: "Child Custody", cardBg: "bg-accent/[0.06] border-accent/20 hover:border-accent/50", iconBg: "bg-accent/15 text-accent" },
  { title: "Child Support", cardBg: "bg-info/[0.06] border-info/20 hover:border-info/50", iconBg: "bg-info/15 text-info" },
];

const PracticeAreasPage = () => {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="hero-gradient py-20 lg:py-28">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="font-display text-4xl font-bold text-primary-foreground md:text-5xl mb-6">
              Our <span className="text-accent">Services</span>
            </h1>
            <p className="text-lg text-primary-foreground/80 md:text-xl">
              We provide full-fledged legal representation on car accidents, personal injury, medical mistakes, immigration, and family law.
            </p>
            <p className="text-primary-foreground/70 mt-4">
              {FIRM_INFO.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* Personal Injury Claims */}
      <section id="personal-injury" className="py-20 lg:py-28">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-accent/10 text-accent mb-6">
              <Car className="h-7 w-7" />
            </div>
            <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
              Personal Injury Claims
            </h2>
            <p className="text-muted-foreground">
              Accidents happen every day. If your accident and resulting injuries were caused by the negligence of another person, you may be entitled to compensation for your pain, suffering, and losses including medical bills and lost wages.
            </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-2">
            {personalInjuryServices.map((service) => (
              <Card key={service.title} className={`group h-full border transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${service.cardBg}`}>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4 mb-4">
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${service.iconBg}`}>
                      <service.icon className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-display text-xl font-semibold text-foreground mb-2">
                        {service.title}
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        {service.description}
                      </p>
                    </div>
                  </div>

                  {service.questions && (
                    <div className="mt-4 p-4 rounded-lg bg-secondary/50">
                      <p className="text-sm font-medium text-foreground mb-2">We address questions like:</p>
                      <ul className="space-y-1">
                        {service.questions.map((q, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                            <CheckCircle className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                            {q}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {service.points && (
                    <div className="mt-4 space-y-2">
                      {service.points.map((point, i) => (
                        <div key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                          <CheckCircle className="h-4 w-4 text-accent shrink-0 mt-0.5" />
                          {point}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="text-center mt-10">
            <Link to="/book" className="inline-block max-w-full">
              <Button variant="hero" size="lg" className="h-auto max-w-full whitespace-normal py-3 text-center">
                Schedule Personal Injury Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Immigration */}
      <section id="immigration" className="py-20 lg:py-28 bg-secondary/50">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-highlight/15 text-highlight mb-6">
              <Scale className="h-7 w-7" />
            </div>
            <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
              Immigration
            </h2>
            <p className="text-muted-foreground">
              Our legal practice provides immigration services ranging from preparing petitions or applications to defending those who are in deportation proceedings.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-12">
            {immigrationServices.map((service) => (
              <Card key={service.title} className={`group h-full border transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${service.cardBg}`}>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition-transform duration-300 group-hover:scale-110 ${service.iconBg}`}>
                      <service.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-foreground mb-1">
                        {service.title}
                      </h3>
                      <p className="text-muted-foreground text-sm">
                        {service.description}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* USCIS Forms */}
          <Card className="max-w-3xl mx-auto border-highlight/20 bg-highlight/[0.05]">
            <CardHeader>
              <CardTitle className="text-lg">Related USCIS Forms</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {USCIS_FORMS.slice(0, 6).map((form) => (
                <a
                  key={form.code}
                  href={form.pdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block p-3 rounded-lg bg-background border border-border hover:border-accent/50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-foreground text-sm">{form.code}</div>
                      <div className="text-xs text-muted-foreground">{form.name}</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-accent" />
                  </div>
                </a>
              ))}
            </CardContent>
          </Card>

          <div className="text-center mt-10">
            <Link to="/book" className="inline-block max-w-full">
              <Button variant="hero" size="lg" className="h-auto max-w-full whitespace-normal py-3 text-center">
                Schedule Immigration Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Family Laws */}
      <section id="family" className="py-20 lg:py-28">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center mb-12">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-lg bg-purple/15 text-purple mb-6">
              <Users className="h-7 w-7" />
            </div>
            <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
              Family Laws
            </h2>
            <p className="text-muted-foreground mb-8">
              We provide family law services in the areas of divorce, paternity, custody and child support issues.
            </p>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4 max-w-4xl mx-auto">
            {familyServices.map((service) => (
              <Card key={service.title} className={`group text-center border transition-all duration-300 hover:-translate-y-1 hover:shadow-md ${service.cardBg}`}>
                <CardContent className="p-6">
                  <div className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${service.iconBg}`}>
                    <Users className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-foreground">
                    {service.title}
                  </h3>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="text-center mt-10">
            <Link to="/book" className="inline-block max-w-full">
              <Button variant="hero" size="lg" className="h-auto max-w-full whitespace-normal py-3 text-center">
                Schedule Family Law Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 lg:py-28 bg-secondary/50">
        <div className="container text-center">
          <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
            Not Sure Which Service You Need?
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto mb-8">
            Schedule a free consultation and Our Legal Team will evaluate your situation
            and recommend the best path forward.
          </p>
          <Link to="/book">
            <Button variant="hero" size="xl">
              Book Free Consultation
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
};

export default PracticeAreasPage;
