import { Link } from "react-router-dom";
import { ArrowRight, Check, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

const pricingPlans = [
  {
    name: "Initial Consultation",
    description: "Evaluate your case with our experts",
    price: "Free",
    priceNote: "No obligation",
    features: [
      "30-minute consultation",
      "Case evaluation",
      "Legal options overview",
      "Q&A with attorney",
    ],
    cta: "Book Now",
    ctaLink: "/book",
    popular: false,
  },
  {
    name: "Immigration Package",
    description: "Green Card, TPS, and visa services",
    price: "$2,500",
    priceNote: "Starting from",
    features: [
      "Full application preparation",
      "Document review & guidance",
      "USCIS form filing",
      "Client portal access",
      "Status updates & communication",
      "Interview preparation",
    ],
    cta: "Get Started",
    ctaLink: "/book",
    popular: true,
  },
  {
    name: "Citizenship Package",
    description: "Naturalization and N-400 services",
    price: "$1,800",
    priceNote: "Starting from",
    features: [
      "N-400 preparation",
      "Eligibility evaluation",
      "Document compilation",
      "Civics test preparation",
      "Interview coaching",
      "Oath ceremony assistance",
    ],
    cta: "Get Started",
    ctaLink: "/book",
    popular: false,
  },
  {
    name: "Family Petition",
    description: "Sponsor your family members",
    price: "$2,000",
    priceNote: "Starting from",
    features: [
      "I-130 petition filing",
      "Relationship documentation",
      "Affidavit of Support prep",
      "Consular processing support",
      "Family interview prep",
      "Ongoing case management",
    ],
    cta: "Get Started",
    ctaLink: "/book",
    popular: false,
  },
];

const personalInjuryNote = {
  title: "Personal Injury Cases",
  description: "We handle personal injury cases on a contingency fee basis. You pay nothing unless we win your case.",
  note: "Free case evaluation • No upfront costs • We only get paid if you win",
};

const paymentOptions = [
  "Credit/Debit Cards",
  "Bank Transfer",
  "Payment Plans Available",
  "Financing Options",
];

const PricingPage = () => {
  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="hero-gradient py-20 lg:py-28">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="font-display text-4xl font-bold text-primary-foreground md:text-5xl mb-6">
              Transparent <span className="text-accent">Pricing</span>
            </h1>
            <p className="text-lg text-primary-foreground/80 md:text-xl">
              Quality legal representation at fair prices. No hidden fees, no surprises.
              Payment plans available to fit your budget.
            </p>
          </div>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="py-20 lg:py-28">
        <div className="container">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            {pricingPlans.map((plan) => (
              <Card
                key={plan.name}
                className={`relative ${
                  plan.popular ? "border-accent shadow-gold" : ""
                }`}
              >
                {plan.popular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                    <span className="bg-accent text-accent-foreground text-xs font-semibold px-3 py-1 rounded-full">
                      Most Popular
                    </span>
                  </div>
                )}
                <CardHeader className="text-center pb-4">
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent className="text-center">
                  <div className="mb-6">
                    <div className="text-sm text-muted-foreground">{plan.priceNote}</div>
                    <div className="font-display text-4xl font-bold text-foreground">
                      {plan.price}
                    </div>
                  </div>
                  <ul className="space-y-3 text-left mb-6">
                    {plan.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-3">
                        <Check className="h-5 w-5 text-accent shrink-0 mt-0.5" />
                        <span className="text-sm text-muted-foreground">{feature}</span>
                      </li>
                    ))}
                  </ul>
                  <Link to={plan.ctaLink}>
                    <Button
                      variant={plan.popular ? "hero" : "outline"}
                      className="w-full"
                    >
                      {plan.cta}
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Personal Injury Section */}
      <section className="py-16 bg-secondary/50">
        <div className="container">
          <Card className="border-accent/30 bg-gradient-to-r from-accent/5 to-transparent">
            <CardContent className="p-8 md:p-12">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div>
                  <h3 className="font-display text-2xl font-bold text-foreground mb-2">
                    {personalInjuryNote.title}
                  </h3>
                  <p className="text-muted-foreground mb-4">
                    {personalInjuryNote.description}
                  </p>
                  <p className="text-sm text-accent font-medium">
                    {personalInjuryNote.note}
                  </p>
                </div>
                <Link to="/book">
                  <Button variant="hero" size="lg">
                    Free Case Evaluation
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Payment Options */}
      <section className="py-20 lg:py-28">
        <div className="container">
          <div className="text-center mb-12">
            <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
              Flexible Payment Options
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              We believe quality legal representation should be accessible.
              That's why we offer multiple payment options.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-4">
            {paymentOptions.map((option) => (
              <div
                key={option}
                className="flex items-center gap-2 bg-secondary px-6 py-3 rounded-full"
              >
                <Check className="h-4 w-4 text-accent" />
                <span className="font-medium text-foreground">{option}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ Link */}
      <section className="py-16 hero-gradient">
        <div className="container text-center">
          <div className="flex items-center justify-center gap-3 mb-4">
            <HelpCircle className="h-6 w-6 text-accent" />
            <h2 className="font-display text-2xl font-bold text-primary-foreground">
              Have Questions?
            </h2>
          </div>
          <p className="text-primary-foreground/80 mb-6">
            Check our FAQ or contact us for more information about our services and pricing.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/faq">
              <Button variant="heroOutline">View FAQ</Button>
            </Link>
            <Link to="/contact">
              <Button variant="hero">Contact Us</Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default PricingPage;
