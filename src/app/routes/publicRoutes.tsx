import { lazy, Suspense } from "react";
import { Navigate, Route } from "react-router-dom";
import { MarketingLayout, SiteFooter } from "@/components/marketing/Layout";
import MarketingHome from "@/pages/marketing/Home";

const MarketingNotFoundPage = lazy(() => import("@/pages/marketing/NotFound"));

const MarketingProduct = lazy(() => import("@/pages/marketing/Product"));
const MarketingPracticeAreas = lazy(() => import("@/pages/marketing/Practices").then((m) => ({ default: m.PracticeAreas })));
const MarketingPracticeDetail = lazy(() => import("@/pages/marketing/Practices").then((m) => ({ default: m.PracticeDetail })));
const MarketingClientPortal = lazy(() => import("@/pages/marketing/ClientPortal"));
const MarketingPricing = lazy(() => import("@/pages/marketing/Pricing"));
const MarketingSecurity = lazy(() => import("@/pages/marketing/Security"));
const MarketingAbout = lazy(() => import("@/pages/marketing/About"));
const MarketingDemo = lazy(() => import("@/pages/marketing/Demo"));
const MarketingLegal = lazy(() => import("@/pages/marketing/Legal"));
const MarketingSignIn = lazy(() => import("@/pages/auth/marketing/SignIn"));
const MarketingCreateAccount = lazy(() => import("@/pages/auth/marketing/CreateAccount"));
const MarketingForgotPassword = lazy(() => import("@/pages/auth/marketing/ForgotPassword"));
const MarketingFirmSetup = lazy(() => import("@/pages/auth/marketing/FirmSetup"));

const MarketingFallback = () => <div className="pp pp-orange-bg min-h-screen" aria-busy="true" aria-label="Loading" />;
const withMarketingFallback = (el: React.ReactNode) => <Suspense fallback={<MarketingFallback />}>{el}</Suspense>;
const MarketingNotFound = () => <div className="pp min-h-screen bg-white">{withMarketingFallback(<MarketingNotFoundPage />)}<SiteFooter /></div>;
const BookingPage = lazy(() => import("@/pages/public/BookingPage"));

export const publicRoutes = (
  <>
    <Route element={<MarketingLayout />}>
      <Route path="/" element={<MarketingHome />} />
      <Route path="/product" element={withMarketingFallback(<MarketingProduct />)} />
      <Route path="/practice-areas" element={withMarketingFallback(<MarketingPracticeAreas />)} />
      <Route path="/practice-areas/:slug" element={withMarketingFallback(<MarketingPracticeDetail />)} />
      <Route path="/client-portal" element={withMarketingFallback(<MarketingClientPortal />)} />
      <Route path="/pricing" element={withMarketingFallback(<MarketingPricing />)} />
      <Route path="/security" element={withMarketingFallback(<MarketingSecurity />)} />
      <Route path="/about" element={withMarketingFallback(<MarketingAbout />)} />
      <Route path="/demo" element={withMarketingFallback(<MarketingDemo />)} />
      <Route path="/terms" element={withMarketingFallback(<MarketingLegal kind="terms" />)} />
      <Route path="/privacy" element={withMarketingFallback(<MarketingLegal kind="privacy" />)} />
    </Route>
    <Route path="/sign-in" element={withMarketingFallback(<MarketingSignIn />)} />
    <Route path="/create-account" element={withMarketingFallback(<MarketingCreateAccount />)} />
    <Route path="/forgot-password" element={withMarketingFallback(<MarketingForgotPassword />)} />
    <Route path="/sign-up" element={withMarketingFallback(<MarketingFirmSetup />)} />

    {/* Legacy login routes redirect to landing page */}
    <Route path="/login" element={<Navigate to="/" replace />} />
    <Route path="/client-login" element={<Navigate to="/" replace />} />
    <Route path="/firm-login" element={<Navigate to="/" replace />} />
    <Route path="/book" element={<BookingPage />} />
    <Route path="/booking" element={<BookingPage />} />
    <Route path="/f/:firmSlug/book" element={<BookingPage />} />
    <Route path="/f/:firmSlug/booking" element={<BookingPage />} />
    <Route path="/faq" element={<Navigate to="/pricing" replace />} />
    <Route path="/contact" element={<Navigate to="/demo" replace />} />
    <Route path="/register" element={<Navigate to="/sign-up" replace />} />
    <Route path="/signup" element={<Navigate to="/sign-up" replace />} />
    <Route path="/features" element={<Navigate to="/product" replace />} />
    <Route path="*" element={<MarketingNotFound />} />
  </>
);
