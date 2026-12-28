import { useState } from "react";
import { Link } from "react-router-dom";
import { Search, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { FAQ_ITEMS } from "@/lib/constants";

const FAQPage = () => {
  const [searchQuery, setSearchQuery] = useState("");

  const categories = [...new Set(FAQ_ITEMS.map((item) => item.category))];

  const filteredFAQs = FAQ_ITEMS.filter(
    (item) =>
      item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.answer.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const getFAQsByCategory = (category: string) =>
    filteredFAQs.filter((item) => item.category === category);

  return (
    <div className="flex flex-col">
      {/* Hero Section */}
      <section className="hero-gradient py-20 lg:py-28">
        <div className="container">
          <div className="max-w-3xl mx-auto text-center">
            <h1 className="font-display text-4xl font-bold text-primary-foreground md:text-5xl mb-6">
              Frequently Asked <span className="text-accent">Questions</span>
            </h1>
            <p className="text-lg text-primary-foreground/80 md:text-xl mb-8">
              Find answers to common questions about our services and the legal process.
            </p>

            {/* Search */}
            <div className="relative max-w-md mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
              <Input
                placeholder="Search questions..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-12 h-12 bg-background/90 border-0"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FAQ Content */}
      <section className="py-20 lg:py-28">
        <div className="container max-w-4xl">
          {filteredFAQs.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-muted-foreground mb-4">
                No questions found matching "{searchQuery}"
              </p>
              <Button variant="outline" onClick={() => setSearchQuery("")}>
                Clear Search
              </Button>
            </div>
          ) : (
            <div className="space-y-12">
              {categories.map((category) => {
                const categoryFAQs = getFAQsByCategory(category);
                if (categoryFAQs.length === 0) return null;

                return (
                  <div key={category}>
                    <h2 className="font-display text-2xl font-bold text-foreground mb-6">
                      {category}
                    </h2>
                    <Accordion type="single" collapsible className="space-y-4">
                      {categoryFAQs.map((item, index) => (
                        <AccordionItem
                          key={index}
                          value={`${category}-${index}`}
                          className="border border-border rounded-lg px-6 data-[state=open]:bg-secondary/30"
                        >
                          <AccordionTrigger className="text-left font-medium hover:no-underline py-5">
                            {item.question}
                          </AccordionTrigger>
                          <AccordionContent className="text-muted-foreground pb-5">
                            {item.answer}
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Still Have Questions */}
      <section className="py-20 lg:py-28 bg-secondary/50">
        <div className="container text-center">
          <h2 className="font-display text-3xl font-bold text-foreground md:text-4xl mb-4">
            Still Have Questions?
          </h2>
          <p className="text-muted-foreground max-w-2xl mx-auto mb-8">
            Our team is here to help. Schedule a free consultation or contact us directly.
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link to="/book">
              <Button variant="hero" size="lg">
                Book Consultation
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
            <Link to="/contact">
              <Button variant="outline" size="lg">
                Contact Us
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};

export default FAQPage;
