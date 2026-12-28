import { Link } from "react-router-dom";
import { Check } from "lucide-react";
import AuthLayout, { CardHeader } from "./AuthLayout";
import { ButtonLink } from "@/components/marketing/ui";
import { useSite } from "@/lib/marketing/site";
import { PATHS } from "@/lib/marketing/routes";
import { useSeo } from "@/lib/marketing/seo";

/** Firms are set up with our team (practice areas, stages, data import), so there's no self-serve firm sign-up yet. */
export default function FirmSetup() {
  const { founding, setup } = useSite();
  useSeo("Set up your firm · Practice Portal", "Get your firm set up on Practice Portal in two weeks, with setup, data import and training included.");
  return (
    <AuthLayout side="Set up your firm in two weeks." sideText={founding.enabled && founding.remaining > 0 ? `${founding.remaining} founding places left: ${founding.line}` : "Setup, data import and training included."}
      topRight={<>Already set up? <Link to={`${PATHS.signIn}?tab=staff`} className="font-extrabold hover:underline">Sign in</Link></>}>
      <CardHeader title="Get your firm set up" sub="We configure your practice areas, import your data and train your team." />
      <ol className="mb-6 space-y-3">
        {setup.map(({ when, title: t }) => (
          <li key={t} className="flex items-center gap-3 rounded-[14px] bg-pp-cream px-4 py-3 text-[15px]">
            <Check size={18} strokeWidth={2.5} className="flex-none text-pp-flame" aria-hidden /><b className="flex-1">{t}</b><span className="text-[13px] font-bold text-pp-flame">{when}</span>
          </li>
        ))}
      </ol>
      <ButtonLink to={`${PATHS.demo}?plan=founding`} variant="orange" className="w-full">Claim a founding place</ButtonLink>
      <ButtonLink to={PATHS.demo} variant="outline" className="mt-3 w-full">Book a 20-minute demo</ButtonLink>
    </AuthLayout>
  );
}
