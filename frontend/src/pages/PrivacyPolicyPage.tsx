import { Link } from "react-router-dom";

import { LegalSection } from "@/components/LegalSection";
import { brand } from "@/config/brand";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PublicPageLayout } from "@/layouts/PublicPageLayout";

const LAST_UPDATED = "September 16, 2026";

export function PrivacyPolicyPage() {
  usePageMeta(
    `Privacy Policy — ${brand.name}`,
    `How ${brand.name} collects, uses, and protects your account and business data.`,
  );

  return (
    <PublicPageLayout>
      <section className="px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <p className="section-label">Legal</p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Privacy Policy</h1>
          <p className="mt-2 text-sm text-slate-500">Last updated: {LAST_UPDATED}</p>
          <p className="mt-6 leading-7 text-slate-600">
            This policy explains what information {brand.name} collects when you use the application, how it is
            used, and how you can request its deletion. It applies to the {brand.name} web application described
            on this site.
          </p>

          <div className="mt-2">
            <LegalSection title="1. Account and business data we collect">
              <p>When you register, we collect the business name, your full name, email address, and a hashed
                password. As you use the application, the business data you choose to enter is stored on your
                account, including customers, suppliers, products, inventory, orders, quotations, purchase orders,
                expenses, invoices, payments, and any notes attached to them.</p>
            </LegalSection>

            <LegalSection title="2. Authentication and cookies">
              <p>Signing in issues a short-lived access token used to authorize API requests, and a refresh token
                stored in an HTTP-only cookie used to keep you signed in without repeated logins. FlowDesk does not
                use third-party advertising or tracking cookies.</p>
            </LegalSection>

            <LegalSection title="3. How we use information">
              <p>Account and business data is used to operate the features you use: displaying your customers,
                inventory, and orders; generating invoices and reconciling payments; producing reports; and
                authenticating and securing your session. Where email delivery is configured, transactional emails
                such as password resets or invoice delivery may be sent on your behalf.</p>
            </LegalSection>

            <LegalSection title="4. Data storage and security">
              <p>Application data is stored in a managed PostgreSQL database. Passwords are stored hashed, not in
                plain text, and access to business data is scoped so that one business cannot see another
                business's records. Access within a business is further restricted by each user's assigned role
                and permissions. No method of electronic storage or transmission is completely secure, and we do
                not claim a specific security certification or guarantee.</p>
            </LegalSection>

            <LegalSection title="5. Third-party hosting services">
              <p>The {brand.name} frontend is hosted on Vercel, and the backend application and database are
                hosted on Render. These providers process data on our behalf as infrastructure hosts and may have
                their own security and privacy practices governing the infrastructure they operate.</p>
            </LegalSection>

            <LegalSection title="6. Data retention and deletion">
              <p>Your account and business data is retained for as long as your account remains active. To request
                deletion of your business's data, contact us using the details below; we will act on verified
                requests from the account owner.</p>
            </LegalSection>

            <LegalSection title="7. Your responsibilities">
              <p>You are responsible for keeping your login credentials confidential, for the accuracy of the data
                you or your team enter, and for notifying us promptly if you suspect unauthorized access to your
                account.</p>
            </LegalSection>

            <LegalSection title="8. Contact us">
              <p>Questions about this policy or a request to access or delete your data can be sent to{" "}
                <a href={`mailto:${brand.supportEmail}`} className="font-semibold text-blue-600 hover:text-blue-700">
                  {brand.supportEmail}
                </a>
                . You can also read our{" "}
                <Link to="/terms" className="font-semibold text-blue-600 hover:text-blue-700">Terms of Service</Link>.
              </p>
            </LegalSection>
          </div>
        </div>
      </section>
    </PublicPageLayout>
  );
}
