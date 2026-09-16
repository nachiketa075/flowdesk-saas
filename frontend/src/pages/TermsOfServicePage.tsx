import { Link } from "react-router-dom";

import { LegalSection } from "@/components/LegalSection";
import { brand } from "@/config/brand";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PublicPageLayout } from "@/layouts/PublicPageLayout";

const LAST_UPDATED = "September 16, 2026";

export function TermsOfServicePage() {
  usePageMeta(
    `Terms of Service — ${brand.name}`,
    `The terms that govern the use of the ${brand.name} business management application.`,
  );

  return (
    <PublicPageLayout>
      <section className="px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="section-label">Legal</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Terms of Service</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: {LAST_UPDATED}</p>
          <p className="mt-6 leading-7 text-slate-600">
            These terms govern your use of the {brand.name} application. By creating an account or using{" "}
            {brand.name}, you agree to them.
          </p>

          <div className="mt-2">
            <LegalSection title="1. Acceptance of terms">
              <p>By registering a business or signing in to {brand.name}, you agree to these Terms of Service and
                to our{" "}
                <Link to="/privacy" className="font-semibold text-blue-600 hover:text-blue-700">Privacy Policy</Link>.
                If you do not agree, do not use the application.</p>
            </LegalSection>

            <LegalSection title="2. Account responsibilities">
              <p>You are responsible for the accuracy of the information you provide when registering, for
                keeping your login credentials confidential, and for all activity that occurs under your account.
                Access for additional team members should be granted through the application's user and role
                management, using the least access each person needs.</p>
            </LegalSection>

            <LegalSection title="3. Permitted use">
              <p>{brand.name} is provided for managing the day-to-day operations of your own business: customers,
                suppliers, products, inventory, orders, quotations, purchase orders, expenses, invoices, payments,
                and related reporting.</p>
            </LegalSection>

            <LegalSection title="4. Prohibited activities">
              <p>You agree not to attempt unauthorized access to another business's data or account, interfere
                with or disrupt the application or its infrastructure, reverse engineer the application beyond
                what applicable law permits, or use the application to store or transmit unlawful content.</p>
            </LegalSection>

            <LegalSection title="5. User-provided business data">
              <p>You retain ownership of the business data you enter into {brand.name} (customers, products,
                orders, financial records, and similar records). You are responsible for the accuracy, legality,
                and appropriateness of the data you or your team enter.</p>
            </LegalSection>

            <LegalSection title="6. Service availability">
              <p>{brand.name} is provided on an "as is" and "as available" basis. We do not guarantee
                uninterrupted or error-free operation, and the service may be unavailable at times for
                maintenance or reasons outside our control.</p>
            </LegalSection>

            <LegalSection title="7. Intellectual property">
              <p>The {brand.name} application, its design, and its underlying code are the property of its
                developer. These terms do not transfer any ownership in the application to you. You keep ownership
                of the business data you enter, as described above.</p>
            </LegalSection>

            <LegalSection title="8. Disclaimer and limitation of liability">
              <p>The application is provided without warranties of any kind, express or implied, including
                fitness for a particular purpose. To the maximum extent permitted by law, we are not liable for
                indirect, incidental, or consequential damages, or for loss of data or business, arising from your
                use of the application.</p>
            </LegalSection>

            <LegalSection title="9. Account termination">
              <p>You may stop using {brand.name} at any time and request deletion of your account and data. We may
                suspend or terminate access for accounts that violate these terms, including the prohibited
                activities described above.</p>
            </LegalSection>

            <LegalSection title="10. Changes to these terms">
              <p>We may update these terms from time to time. Continued use of {brand.name} after an update
                constitutes acceptance of the revised terms. Material changes will be reflected by updating the
                "Last updated" date above.</p>
            </LegalSection>

            <LegalSection title="11. Contact us">
              <p>Questions about these terms can be sent to{" "}
                <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-blue-600 hover:text-blue-700">
                  {brand.supportEmail}
                </a>.</p>
            </LegalSection>
          </div>
        </div>
      </section>
    </PublicPageLayout>
  );
}
