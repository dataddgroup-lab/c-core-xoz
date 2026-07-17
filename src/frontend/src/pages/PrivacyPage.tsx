import AppLayout from "@/layouts/AppLayout";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Shield } from "lucide-react";

const LAST_UPDATED = "April 13, 2026";

interface SectionProps {
  id: string;
  title: string;
  children: React.ReactNode;
}

function Section({ id, title, children }: SectionProps) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="text-xl font-bold font-display text-foreground mb-3 pb-2 border-b border-border">
        {title}
      </h2>
      <div className="text-foreground/80 space-y-3 text-sm leading-relaxed">
        {children}
      </div>
    </section>
  );
}

interface RightItemProps {
  title: string;
  description: string;
}

function RightItem({ title, description }: RightItemProps) {
  return (
    <div className="bg-muted/30 rounded-lg p-3 border border-border">
      <p className="font-semibold text-foreground text-xs uppercase tracking-wide mb-1">
        {title}
      </p>
      <p className="text-sm text-foreground/75">{description}</p>
    </div>
  );
}

export default function PrivacyPage() {
  return (
    <AppLayout>
      <div className="flex-1 overflow-y-auto bg-background">
        {/* Page header */}
        <div className="bg-card border-b border-border px-6 py-5">
          <div className="max-w-4xl mx-auto">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3">
              <Link
                to="/dashboard"
                className="hover:text-foreground transition-colors"
              >
                Home
              </Link>
              <ChevronRight className="size-3" />
              <span className="text-foreground">Privacy Policy</span>
            </nav>
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center size-10 rounded-lg bg-accent/10 shrink-0 mt-0.5">
                <Shield className="size-5 text-accent" />
              </div>
              <div>
                <h1 className="text-2xl font-bold font-display text-foreground">
                  Privacy Policy & Data Privacy Agreement
                </h1>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Last Updated:{" "}
                  <span className="font-medium text-foreground">
                    {LAST_UPDATED}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-4xl mx-auto px-6 py-8 space-y-10">
          {/* Intro callout */}
          <div className="bg-accent/5 border border-accent/20 rounded-xl p-5 text-sm text-foreground/80 leading-relaxed">
            This Privacy Policy explains how Data Driven Design Group, LLC
            collects, uses, stores, and protects the personal data of
            individuals who use C-CORE OS. This policy is designed to comply
            with the General Data Protection Regulation (GDPR) and applicable
            U.S. privacy laws. If you have questions, contact us at{" "}
            <a
              href="mailto:dataddgroup@gmail.com"
              className="text-accent hover:underline"
            >
              dataddgroup@gmail.com
            </a>
            .
          </div>

          <Section id="introduction" title="1. Introduction">
            <p>
              Data Driven Design Group, LLC ("Company," "we," "us," or "our"), a
              Florida limited liability company, operates C-CORE OS, a SaaS
              platform for professional services firms across consulting,
              pharma, biotech, architecture, engineering, and related
              industries.
            </p>
            <p>
              For clients located in the European Economic Area (EEA), the
              United Kingdom, or Switzerland, Data Driven Design Group, LLC acts
              as the <strong>data controller</strong> with respect to personal
              data processed through the platform. For firm-level employee data,
              the subscribing firm acts as the data controller and we act as a{" "}
              <strong>data processor</strong> on their behalf.
            </p>
            <p>
              This policy applies to all users of the C-CORE OS web and mobile
              applications, including administrators, project managers, and
              staff members.
            </p>
          </Section>

          <Section id="data-collected" title="2. Data We Collect">
            <p>We collect and process the following categories of data:</p>
            <div className="space-y-2">
              <div className="border border-border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-muted/40 text-left">
                      <th className="px-3 py-2 font-semibold text-foreground">
                        Category
                      </th>
                      <th className="px-3 py-2 font-semibold text-foreground">
                        Examples
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[
                      [
                        "Firm Information",
                        "Company name, address, billing contact, subscription status",
                      ],
                      [
                        "Employee Records",
                        "Names, email addresses, job titles, roles, employment type, hire dates",
                      ],
                      [
                        "Time & Expense Entries",
                        "Hours logged, project assignments, expense amounts, categories, receipts",
                      ],
                      [
                        "PTO Records",
                        "Leave requests, PTO balances, accrual policies, approval history",
                      ],
                      [
                        "Project Data",
                        "Project names, budgets, timelines, milestones, resource allocations",
                      ],
                      [
                        "Financial Data",
                        "Invoices, billing records, expense reports, budget figures",
                      ],
                      [
                        "File Attachments",
                        "Receipts, invoices, contracts, supporting documentation uploaded by users",
                      ],
                      [
                        "Audit Logs",
                        "Record of all changes — who changed what, when, old and new values",
                      ],
                      [
                        "Usage Analytics",
                        "Feature usage patterns, session data, error logs (no personally identifiable information in analytics)",
                      ],
                      [
                        "Account Credentials",
                        "Hashed passwords and Internet Identity authentication tokens (we never store plaintext passwords)",
                      ],
                    ].map(([cat, ex]) => (
                      <tr key={cat} className="hover:bg-muted/20">
                        <td className="px-3 py-2 font-medium text-foreground/90 align-top">
                          {cat}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {ex}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Section>

          <Section id="how-we-use" title="3. How We Use Your Data">
            <p>We process personal data for the following purposes:</p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                <strong>Providing the Service:</strong> Operating, maintaining,
                and improving the platform features you use
              </li>
              <li>
                <strong>Billing & Payments:</strong> Processing subscription
                payments, generating invoices, managing subscription lifecycle
              </li>
              <li>
                <strong>Customer Support:</strong> Responding to support
                requests, diagnosing platform issues, resolving disputes
              </li>
              <li>
                <strong>Security & Fraud Prevention:</strong> Detecting and
                preventing unauthorized access or abuse
              </li>
              <li>
                <strong>Legal Compliance:</strong> Fulfilling obligations under
                applicable laws and responding to lawful requests
              </li>
              <li>
                <strong>Service Communications:</strong> Sending notifications
                about your account, billing, platform updates, and security
                alerts
              </li>
              <li>
                <strong>Analytics & Improvements:</strong> Understanding how the
                platform is used to improve features (aggregated,
                non-identifiable data only)
              </li>
            </ul>
            <p>
              We do not sell, rent, or share your personal data or your firm's
              business data with third parties for their own marketing purposes.
            </p>
          </Section>

          <Section id="icp-storage" title="4. Internet Computer Storage">
            <p>
              C-CORE OS stores all firm data on the{" "}
              <strong>Internet Computer Protocol (ICP)</strong>, a decentralized
              computing network. This has specific privacy implications:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                Data is replicated across multiple independent nodes in a subnet
                — no single server holds your data
              </li>
              <li>
                Data is encrypted in transit and at rest using cryptographic
                mechanisms provided by the ICP protocol
              </li>
              <li>
                Access to data is controlled by smart contract (canister) logic
                — no human employee can directly query your raw data without
                going through the application layer
              </li>
              <li>
                Canister state (your data) persists through maintenance,
                restarts, and node failures
              </li>
              <li>
                Data stored on ICP is subject to the decentralized governance
                model of the ICP network, which operates independently of Data
                Driven Design Group, LLC
              </li>
            </ul>
            <p>
              While ICP provides strong infrastructure-level security, we
              implement additional application-level access controls to ensure
              only authorized users within your firm can access your data.
            </p>
          </Section>

          <Section id="security" title="5. Data Security">
            <p>
              We implement industry-standard security measures to protect your
              data:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                <strong>Encryption in Transit:</strong> All data transmitted
                between your browser and the platform uses TLS 1.2+ encryption
              </li>
              <li>
                <strong>Encryption at Rest:</strong> Data stored on the ICP is
                protected by the network's cryptographic guarantees
              </li>
              <li>
                <strong>Multi-Node Replication:</strong> Data is replicated
                across multiple independent nodes, eliminating single points of
                failure
              </li>
              <li>
                <strong>Role-Based Access Control:</strong> Strict RBAC enforced
                at the application level — users only see data they're
                authorized to access
              </li>
              <li>
                <strong>Audit Logging:</strong> All data access and
                modifications are logged with timestamps, user identity, and
                change details
              </li>
              <li>
                <strong>No Direct Database Access:</strong> Our staff does not
                have direct read access to your business data; all access goes
                through the application's access control layer
              </li>
            </ul>
            <p>
              In the event of a data breach that affects your personal data, we
              will notify affected firms within 72 hours of becoming aware, as
              required by GDPR Article 33.
            </p>
          </Section>

          <Section id="retention" title="6. Data Retention">
            <p>
              We retain your firm's data for the duration of your active
              subscription plus <strong>30 days following cancellation</strong>.
              This grace period allows you to export your data before permanent
              deletion.
            </p>
            <p>
              Audit logs are retained for 7 years for compliance purposes
              (accessible by your firm's admin during the active subscription).
            </p>
            <p>
              After the 30-day post-cancellation window, all firm data is
              permanently and irreversibly deleted from the platform, including
              all backups and replicated copies. We recommend exporting your
              data before cancelling.
            </p>
          </Section>

          <Section id="gdpr-rights" title="7. Your Rights Under GDPR">
            <p>
              If you are located in the European Economic Area, United Kingdom,
              or Switzerland, you have the following rights under the General
              Data Protection Regulation (GDPR):
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <RightItem
                title="Right of Access"
                description="Request a copy of all personal data we hold about you and information about how it is processed."
              />
              <RightItem
                title="Right to Rectification"
                description="Request correction of inaccurate or incomplete personal data we hold about you."
              />
              <RightItem
                title="Right to Erasure"
                description='Request deletion of your personal data ("right to be forgotten") in certain circumstances.'
              />
              <RightItem
                title="Right to Portability"
                description="Request your personal data in a structured, machine-readable format for transfer to another service."
              />
              <RightItem
                title="Right to Restriction"
                description="Request restriction of processing of your personal data in certain circumstances."
              />
              <RightItem
                title="Right to Object"
                description="Object to processing of your personal data where we are relying on legitimate interests as the legal basis."
              />
              <RightItem
                title="Right to Withdraw Consent"
                description="Where we rely on your consent to process data, you may withdraw it at any time without affecting prior processing."
              />
              <RightItem
                title="Right to Lodge a Complaint"
                description="Lodge a complaint with your local data protection supervisory authority if you believe your rights have been violated."
              />
            </div>
            <p className="mt-3">
              To exercise any of these rights, please see Section 8 (Data
              Subject Requests) below. We will respond to verified requests
              within 30 days.
            </p>
          </Section>

          <Section id="data-subject-requests" title="8. Data Subject Requests">
            <p>
              To exercise your GDPR rights or submit any privacy-related
              request, contact our Privacy team:
            </p>
            <div className="bg-muted/40 rounded-lg p-4 mt-3 space-y-1">
              <p className="font-semibold text-foreground">Privacy Officer</p>
              <p>Data Driven Design Group, LLC</p>
              <p>123 Innovation Drive, Suite 400</p>
              <p>Tampa, Florida 33601</p>
              <p>
                Email:{" "}
                <a
                  href="mailto:dataddgroup@gmail.com"
                  className="text-accent hover:underline"
                >
                  dataddgroup@gmail.com
                </a>
              </p>
            </div>
            <p className="mt-3">
              We may ask you to verify your identity before processing a
              request. For requests submitted by firms on behalf of their
              employees, the firm's administrator must authorize the request.
            </p>
            <p>
              If you are not satisfied with our response, you have the right to
              lodge a complaint with your relevant data protection authority
              (e.g., the ICO in the UK, or your EU member state's supervisory
              authority).
            </p>
          </Section>

          <Section id="data-transfers" title="9. International Data Transfers">
            <p>
              C-CORE OS data is stored on the Internet Computer Protocol
              network, which operates across globally distributed nodes. Node
              locations may include jurisdictions outside the EEA, UK, or your
              country of residence.
            </p>
            <p>
              The ICP network's decentralized architecture means data may be
              replicated to nodes in multiple geographic regions as part of
              normal operation. Data Driven Design Group, LLC does not control
              the specific geographic distribution of ICP nodes.
            </p>
            <p>
              For EEA/UK users, we rely on the necessity of performance of a
              contract as the legal basis for these transfers, and we ensure
              appropriate safeguards are in place through the use of ICP's
              cryptographic security guarantees.
            </p>
          </Section>

          <Section id="third-parties" title="10. Third-Party Services">
            <p>
              We may engage the following third-party service providers to
              operate the Service. Each is bound by their own privacy policy and
              appropriate data processing agreements:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                <strong>Stripe (billing):</strong> Payment processing for
                subscriptions. Stripe's privacy policy governs their handling of
                payment data. We do not store full credit card numbers. See{" "}
                <a
                  href="https://stripe.com/privacy"
                  className="text-accent hover:underline"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  stripe.com/privacy
                </a>
              </li>
              <li>
                <strong>Email Service Provider:</strong> Transactional email
                delivery for notifications and alerts. Only name and email
                address are shared as necessary for delivery
              </li>
              <li>
                <strong>Internet Computer Protocol (ICP):</strong> Core
                infrastructure for data storage and computation
              </li>
            </ul>
            <p>
              We do not share your firm's business data (projects, time entries,
              financials, HR records) with any third party except as required to
              operate the Service or comply with law.
            </p>
          </Section>

          <Section id="children" title="11. Children's Privacy">
            <p>
              C-CORE OS is a professional business platform intended for use by
              firms and their employees. The Service is not directed to
              individuals under the age of 16. We do not knowingly collect
              personal data from anyone under 16 years of age.
            </p>
            <p>
              If you become aware that a person under 16 has provided personal
              data through the platform, please contact us at
              dataddgroup@gmail.com and we will take steps to delete that
              information.
            </p>
          </Section>

          <Section id="policy-changes" title="12. Changes to This Policy">
            <p>
              We may update this Privacy Policy from time to time to reflect
              changes in our practices, applicable law, or platform features.
              When we make material changes, we will:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Update the "Last Updated" date at the top of this page</li>
              <li>Display an in-app notification to administrators</li>
              <li>
                Send an email notification to the firm's primary contact for
                significant changes
              </li>
            </ul>
            <p>
              Your continued use of the Service after the effective date of
              changes constitutes acceptance of the updated policy. If you do
              not agree to the changes, you may cancel your subscription before
              the changes take effect.
            </p>
          </Section>

          <Section id="contact" title="13. Contact Us">
            <p>
              For privacy questions, data subject requests, or to report a
              potential privacy concern:
            </p>
            <div className="bg-muted/40 rounded-lg p-4 mt-3 space-y-1">
              <p className="font-semibold text-foreground">
                Data Driven Design Group, LLC
              </p>
              <p>Attn: Privacy Officer</p>
              <p>123 Innovation Drive, Suite 400</p>
              <p>Tampa, Florida 33601</p>
              <p>
                Email:{" "}
                <a
                  href="mailto:dataddgroup@gmail.com"
                  className="text-accent hover:underline"
                >
                  dataddgroup@gmail.com
                </a>
              </p>
              <p>
                General:{" "}
                <a
                  href="mailto:dataddgroup@gmail.com"
                  className="text-accent hover:underline"
                >
                  dataddgroup@gmail.com
                </a>
              </p>
            </div>
          </Section>

          <div className="border-t border-border pt-6 text-xs text-muted-foreground">
            <p>
              © {new Date().getFullYear()} Data Driven Design Group, LLC. All
              rights reserved. This Privacy Policy was last updated on{" "}
              {LAST_UPDATED}.
            </p>
            <p className="mt-1">
              Also see our{" "}
              <Link to="/terms" className="text-accent hover:underline">
                Terms of Service
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
