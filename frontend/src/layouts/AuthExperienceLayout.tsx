import { useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, BarChart3, Boxes, Building2, ShieldCheck, Users, type LucideIcon } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandLink } from "@/components/BrandLink";
import { brand } from "@/config/brand";
import { LoginProductPreview } from "@/features/auth/LoginProductPreview";
import { Footer } from "@/components/Footer";
import { PageTransition } from "@/components/motion/PageTransition";

type AuthVariant = "login" | "register" | "forgot" | "reset";
type AuthCopy = {
  eyebrow: string;
  heading: [string, string];
  description: string;
  features: { icon: LucideIcon; title: string; text: string }[];
};

const accessFeatures = [
  { icon: ShieldCheck, title: "Secure and private", text: "Your data stays protected." },
  { icon: Users, title: "Your workspace, together", text: "Keep your team connected." },
  { icon: BarChart3, title: "Ready when you are", text: "Return to what matters." },
];

const copyByVariant: Record<AuthVariant, AuthCopy> = {
  login: {
    eyebrow: "Welcome back",
    heading: ["Manage your business", "with confidence"],
    description: "Sign in to continue managing your customers, products, inventory, orders, invoices, payments, and reports from one place.",
    features: [
      { icon: BarChart3, title: "Real-time insights", text: "Track what matters most." },
      { icon: ShieldCheck, title: "Secure and private", text: "Your data stays protected." },
      { icon: Building2, title: "Built to grow", text: "Simple and scalable." },
    ],
  },
  register: {
    eyebrow: `Get started with ${brand.name}`,
    heading: ["Run your business", "from one place."],
    description: "Create your workspace and bring customers, products, inventory, orders, payments, invoices and reports together.",
    features: [
      { icon: Users, title: "Keep customers organized", text: "Every relationship, in one place." },
      { icon: Boxes, title: "Stay on top of inventory", text: "Know what is in stock." },
      { icon: BarChart3, title: "Understand your business", text: "Turn activity into insights." },
    ],
  },
  forgot: {
    eyebrow: "Account recovery",
    heading: ["A fresh start.", "The same workspace."],
    description: "Get back to the customers, orders and everyday work that keep your business moving.",
    features: accessFeatures,
  },
  reset: {
    eyebrow: "Secure access",
    heading: ["Back to business.", "With confidence."],
    description: "Choose a new password and return to your connected workspace.",
    features: accessFeatures,
  },
};

export function AuthExperienceLayout({ variant, title, description, children }: {
  variant: AuthVariant;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const copy = copyByVariant[variant];
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => { root.classList.toggle("dark", wasDark); };
  }, []);

  return (
    <main className="public-page grid min-h-screen overflow-x-clip bg-[#FAFAFA] lg:grid-cols-2">
      <section aria-label="Your connected workspace" className="auth-brand-panel relative hidden min-h-screen overflow-hidden border-r border-blue-100 bg-gradient-to-br from-white via-blue-50 to-indigo-100/70 px-8 pt-8 lg:flex lg:flex-col xl:px-14 xl:pt-10">
        <div aria-hidden="true" className="auth-glow pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_20%,rgba(147,197,253,0.35),transparent_30%),radial-gradient(circle_at_90%_50%,rgba(199,210,254,0.4),transparent_35%)]" />
        <BrandLink className="auth-brand relative self-start"><BrandLogo /></BrandLink>
        <div className="relative mx-auto flex w-full max-w-xl flex-1 flex-col pt-12 xl:pt-16">
          <div className="auth-heading">
            <p className="section-label">{copy.eyebrow}</p>
            <p className="auth-headline mt-4 text-4xl font-semibold tracking-[-0.035em] text-slate-950 xl:text-5xl">
              {copy.heading[0]}<br />{copy.heading[1]}
            </p>
            <p className="auth-description mt-5 max-w-lg text-sm leading-6 text-slate-600 xl:text-base xl:leading-7">{copy.description}</p>
          </div>
          <div className="mt-7 grid gap-4 xl:grid-cols-3">
            {copy.features.map(({ icon: Icon, title: featureTitle, text }, index) => (
              <div key={featureTitle} className="auth-feature flex items-start gap-3 xl:block" style={{ animationDelay: `${120 + index * 50}ms` }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-white text-blue-600 shadow-sm"><Icon aria-hidden="true" className="h-4 w-4" /></span>
                <div className="xl:mt-3"><p className="text-xs font-semibold text-slate-800">{featureTitle}</p><p className="mt-0.5 text-[11px] leading-4 text-slate-500">{text}</p></div>
              </div>
            ))}
          </div>
          <div className="relative mt-auto translate-y-8 pt-10"><LoginProductPreview /></div>
        </div>
      </section>

      <section aria-labelledby="auth-title" className="relative flex min-h-screen min-w-0 flex-col bg-[#FAFAFA] px-5 py-5 sm:px-8 sm:py-8 lg:px-12 xl:px-16">
        <div className="flex items-center justify-between gap-2 lg:justify-end">
          <BrandLink className="lg:hidden"><BrandLogo /></BrandLink>
          <Link to="/" className="auth-back public-link inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-2 text-sm font-medium text-slate-600 hover:bg-white hover:text-blue-700"><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to home</Link>
        </div>
        <PageTransition className="flex flex-1"><div className="flex flex-1 items-center justify-center py-8 sm:py-10">
          <div className="w-full max-w-lg">
            <div className="auth-login-card rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_24px_60px_-32px_rgba(15,23,42,0.3)] sm:p-10">
              <BrandLink className="mb-7 hidden lg:inline-flex"><BrandLogo /></BrandLink>
              <div className="auth-card-heading">
                <p className="section-label mb-3">{copy.eyebrow}</p>
                <h1 id="auth-title" className="text-2xl font-semibold tracking-tight text-slate-950">{title}</h1>
                {description && <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>}
              </div>
              {children}
            </div>
            <div className="mt-6 text-center"><p className="text-xs font-medium text-slate-500">Secure <span aria-hidden="true">&bull;</span> Private <span aria-hidden="true">&bull;</span> Reliable</p><p className="mt-1 text-xs text-slate-500">Your business data stays protected.</p></div>
          </div>
        </div></PageTransition>
        <Footer variant="auth" />
      </section>
    </main>
  );
}
