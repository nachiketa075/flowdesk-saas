import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Mail, MailCheck } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { brand } from "@/config/brand";
import { contactSchema, type ContactFormValues } from "@/features/contact/schemas";
import { Reveal } from "@/features/landing/Reveal";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PublicPageLayout } from "@/layouts/PublicPageLayout";

function buildMailtoHref(values: ContactFormValues): string {
  const body = `From: ${values.name} (${values.email})\n\n${values.message}`;
  const params = new URLSearchParams({ subject: values.subject, body });
  return `mailto:${brand.supportEmail}?${params.toString().replace(/\+/g, "%20")}`;
}

export function ContactPage() {
  usePageMeta(
    `Contact ${brand.name} — Get in touch`,
    `Have a question about ${brand.name}? Send a message or email ${brand.supportEmail} directly.`,
  );
  const [mailtoHref, setMailtoHref] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormValues>({ resolver: zodResolver(contactSchema) });

  const onSubmit = (values: ContactFormValues) => {
    const href = buildMailtoHref(values);
    setMailtoHref(href);
    reset(values);
    if (typeof window !== "undefined") {
      window.location.href = href;
    }
  };

  return (
    <PublicPageLayout>
      <section className="public-section px-5 py-16 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <Reveal>
            <p className="section-label">Contact us</p>
            <h1 className="mt-4 text-balance text-4xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-5xl">
              Get in touch
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg">
              Questions about {brand.name}, or need help with your account? Send a message below, or email us
              directly at{" "}
              <a href={`mailto:${brand.supportEmail}`} className="public-link font-semibold text-blue-600 hover:text-blue-700">
                {brand.supportEmail}
              </a>
              .
            </p>
          </Reveal>
        </div>

        <Reveal className="mx-auto mt-10 max-w-xl" delay={80}>
          <div className="public-card rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-4">
              <Input
                label="Name"
                placeholder="Your name"
                autoComplete="name"
                error={errors.name?.message}
                {...register("name")}
              />
              <Input
                label="Email address"
                type="email"
                placeholder="you@company.com"
                autoComplete="email"
                error={errors.email?.message}
                {...register("email")}
              />
              <Input
                label="Subject"
                placeholder="What is this about?"
                error={errors.subject?.message}
                {...register("subject")}
              />
              <Textarea
                label="Message"
                placeholder="How can we help?"
                error={errors.message?.message}
                {...register("message")}
              />
              <p className="text-xs text-slate-500">
                FlowDesk does not send this form to a server. Submitting opens your email application with this
                message addressed to {brand.supportEmail}.
              </p>
              <Button type="submit" size="lg" className="mt-1 w-full">
                <Mail className="h-4 w-4" aria-hidden="true" />
                Send message
              </Button>
            </form>

            {mailtoHref && (
              <div role="status" aria-live="polite" className="mt-5 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left">
                <MailCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div className="text-sm leading-6 text-emerald-800">
                  <p className="font-semibold">Your email application should now be opening.</p>
                  <p className="mt-1">
                    It will have this message ready to send to {brand.supportEmail}. Nothing happened?{" "}
                    <a href={mailtoHref} className="public-link font-semibold underline underline-offset-2 hover:text-emerald-900">
                      Open your email app
                    </a>{" "}
                    or email us directly at{" "}
                    <a href={`mailto:${brand.supportEmail}`} className="public-link font-semibold underline underline-offset-2 hover:text-emerald-900">
                      {brand.supportEmail}
                    </a>
                    .
                  </p>
                </div>
              </div>
            )}
          </div>
        </Reveal>
      </section>
    </PublicPageLayout>
  );
}
