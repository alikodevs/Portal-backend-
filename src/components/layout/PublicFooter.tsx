import { Link } from "react-router-dom";
import { Scale, Phone, Mail, MapPin, Facebook, Linkedin } from "lucide-react";
import { DISCLAIMERS, FIRM_INFO, PRACTICE_AREAS } from "@/lib/constants";

const PublicFooter = () => {
  return (
    <footer className="border-t border-border bg-primary text-primary-foreground">
      <div className="container py-12 lg:py-16">
        <div className="grid gap-8 lg:grid-cols-4">
          {/* Brand */}
          <div className="lg:col-span-1">
            <Link to="/" className="flex items-center gap-2.5 mb-4">
              <img
                src="/practice-portal-icon-dark.png"
                alt="Practice Portal"
                className="h-11 w-11 object-contain shrink-0"
              />
              <div className="flex flex-col">
                <span className="font-display text-lg font-bold">Practice Portal</span>
                <span className="text-xs text-primary-foreground/70">Legal Practice Management</span>
              </div>
            </Link>
            <p className="text-sm text-primary-foreground/70 mb-4">
              {FIRM_INFO.description}
            </p>
            <div className="flex gap-3">
              <a href="#" className="p-2 rounded-full bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors">
                <Facebook className="h-4 w-4" />
              </a>
              <a href="#" className="p-2 rounded-full bg-primary-foreground/10 hover:bg-primary-foreground/20 transition-colors">
                <Linkedin className="h-4 w-4" />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="font-display font-semibold mb-4">Quick Links</h4>
            <ul className="space-y-2 text-sm text-primary-foreground/70">
              <li><Link to="/about" className="hover:text-accent transition-colors">About</Link></li>
              <li><Link to="/practice-areas" className="hover:text-accent transition-colors">Services</Link></li>
              <li><Link to="/faq" className="hover:text-accent transition-colors">FAQ</Link></li>
              <li><Link to="/contact" className="hover:text-accent transition-colors">Contact</Link></li>
              <li><Link to="/book" className="hover:text-accent transition-colors">Book Consultation</Link></li>
            </ul>
          </div>

          {/* Practice Areas */}
          <div>
            <h4 className="font-display font-semibold mb-4">Services</h4>
            <ul className="space-y-2 text-sm text-primary-foreground/70">
              {PRACTICE_AREAS.map((area) => (
                <li key={area.id}>
                  <Link to={`/practice-areas#${area.id}`} className="hover:text-accent transition-colors">
                    {area.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h4 className="font-display font-semibold mb-4">Contact Us</h4>
            <ul className="space-y-3 text-sm text-primary-foreground/70">
              <li className="flex items-start gap-3">
                <MapPin className="h-4 w-4 mt-0.5 text-accent" />
                <span>
                  {FIRM_INFO.locations[0].address}<br />
                  {FIRM_INFO.locations[0].city}, {FIRM_INFO.locations[0].state} {FIRM_INFO.locations[0].zip}
                </span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="h-4 w-4 text-accent" />
                <span>{FIRM_INFO.locations[0].phone}</span>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="h-4 w-4 text-accent" />
                <span>{FIRM_INFO.email}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mt-12 pt-8 border-t border-primary-foreground/10">
          <p className="text-xs text-primary-foreground/50 mb-4">
            {DISCLAIMERS.general}
          </p>
          <p className="text-xs text-primary-foreground/50">
            {DISCLAIMERS.noGuarantee}
          </p>
        </div>

        {/* Copyright */}
        <div className="mt-8 flex flex-col gap-4 text-xs text-primary-foreground/50 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {FIRM_INFO.name}. All rights reserved.</p>
          <div className="flex gap-4">
            <Link to="/privacy" className="hover:text-accent transition-colors">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-accent transition-colors">Terms of Service</Link>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default PublicFooter;
