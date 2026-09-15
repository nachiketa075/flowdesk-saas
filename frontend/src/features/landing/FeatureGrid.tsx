import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, Boxes, FileText, ShieldCheck, ShoppingCart, Users } from "lucide-react";

import { cardHover } from "@/components/motion/variants";
import { usePointerTilt } from "@/hooks/usePointerTilt";
import { Reveal } from "./Reveal";

const features = [
  { icon: Users, label: "Customers & suppliers", title: "Relationships that last.", text: "Keep every contact, order, and transaction connected in one workspace.", image: "relationships", tone: "blue" },
  { icon: Boxes, label: "Inventory control", title: "Stock without the guesswork.", text: "Know what you have, spot what's running low, and keep your shelves ready.", image: "inventory", tone: "indigo" },
  { icon: ShoppingCart, label: "Order management", title: "From order to done.", text: "Keep orders moving from creation to fulfillment, with inventory in sync.", image: "orders", tone: "cyan" },
  { icon: FileText, label: "Invoices & payments", title: "Every payment, in view.", text: "Send clear invoices, reconcile payments, and stay on top of every balance.", image: "payments", tone: "blue" },
  { icon: BarChart3, label: "Business reports", title: "See the bigger picture.", text: "Turn your sales, stock, and cash activity into a clearer view of your business.", image: "insights", tone: "teal" },
  { icon: ShieldCheck, label: "Roles & secure access", title: "Your team. The right access.", text: "Give everyone the access they need, while keeping your workspace protected.", image: "security", tone: "indigo" },
];

function usesFinePointer() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(hover: hover) and (pointer: fine)").matches);
}

interface FeatureTileProps {
  icon: LucideIcon;
  label: string;
  title: string;
  text: string;
  image: string;
  tone: string;
}

function FeatureTile({ icon: Icon, label, title, text, image, tone }: FeatureTileProps) {
  const reduceMotion = useReducedMotion();
  const [finePointer] = useState(usesFinePointer);
  const tiltEnabled = finePointer && !reduceMotion;
  const { rotateX, rotateY, onPointerMove, onPointerLeave } = usePointerTilt(tiltEnabled);

  return (
    <motion.article
      className="feature-tile polished-border relative isolate flex h-full min-h-[320px] flex-col overflow-hidden rounded-2xl border border-slate-200/80 p-6 [transform-style:preserve-3d] [perspective:800px] sm:p-7"
      data-tone={tone}
      whileHover={reduceMotion ? undefined : cardHover}
      style={tiltEnabled ? { rotateX, rotateY } : undefined}
      onPointerMove={tiltEnabled ? onPointerMove : undefined}
      onPointerLeave={tiltEnabled ? onPointerLeave : undefined}
    >
      <div aria-hidden="true" className="feature-tile-art pointer-events-none absolute inset-0 -z-20" style={{ backgroundImage: `url('/images/features/${image}.svg')` }} />
      <div aria-hidden="true" className="feature-tile-wash pointer-events-none absolute inset-0 -z-10" />
      <div aria-hidden="true" className="feature-tile-sheen pointer-events-none absolute inset-0" />
      <span className="feature-tile-icon flex h-11 w-11 items-center justify-center rounded-xl border border-white bg-white/90 shadow-sm"><Icon aria-hidden="true" className="h-5 w-5" /></span>
      <div className="relative mt-auto pt-20">
        <p className="feature-tile-label text-[10px] font-semibold uppercase tracking-[0.12em]">{label}</p>
        <h3 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-slate-950">{title}</h3>
        <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
      </div>
    </motion.article>
  );
}

export function FeatureGrid() {
  return (
    <section id="features" aria-labelledby="features-title" className="public-section scroll-mt-20 bg-blue-50/50 px-5 py-20 sm:px-8 sm:py-24">
      <div className="mx-auto max-w-7xl">
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className="section-label">One workspace. Every part of your business.</p>
          <h2 id="features-title" className="mt-3 text-balance text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Less busywork. <span className="text-blue-600">More momentum.</span></h2>
          <p className="mt-4 leading-7 text-slate-600">Bring your people, products, and payments together. Make room for the work that moves you forward.</p>
        </Reveal>
        <div className="mt-10 grid auto-rows-fr gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map(({ image, ...feature }, index) => (
            <Reveal key={image} delay={(index % 3) * 45} className="h-full">
              <FeatureTile image={image} {...feature} />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
