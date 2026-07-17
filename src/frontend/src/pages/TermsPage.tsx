import AppLayout from "@/layouts/AppLayout";
import { Link } from "@tanstack/react-router";
import { ChevronRight, FileText } from "lucide-react";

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

export default function TermsPage() {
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
              <span className="text-foreground">Terms of Service</span>
            </nav>
            <div className="flex items-start gap-3">
              <div className="flex items-center justify-center size-10 rounded-lg bg-accent/10 shrink-0 mt-0.5">
                <FileText className="size-5 text-accent" />
              </div>
              <div>
                <h1 className="text-2xl font-bold font-display text-foreground">
                  Terms of Service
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
            Please read these Terms of Service carefully before using C-CORE OS.
            By accessing or using the platform, you agree to be bound by these
            terms on behalf of yourself and your firm.
          </div>

          <Section
            id="acceptance"
            title="1. Introduction & Acceptance of Terms"
          >
            <p>
              These Terms of Service ("Terms") constitute a legally binding
              agreement between Data Driven Design Group, LLC ("Company," "we,"
              "us," or "our") and the firm or individual ("Client," "you," or
              "your") accessing or using the C-CORE OS platform ("Service").
            </p>
            <p>
              By creating an account, accessing the Service, or authorizing any
              user within your firm to access the Service, you confirm that you
              have read, understood, and agree to these Terms. If you do not
              agree, you may not use the Service.
            </p>
            <p>
              These Terms apply to all users of the platform, including
              administrators, project managers, and staff members acting on
              behalf of the subscribing firm.
            </p>
          </Section>

          <Section id="description" title="2. Description of Service">
            <p>
              C-CORE OS is a cloud-based SaaS (Software as a Service) platform
              purpose-built for professional services firms including
              consulting, pharma, biotech, architecture, engineering, and
              related industries. The platform provides tools for project
              management, time and expense tracking, billing and invoicing,
              accounting, resource planning, HR management, analytics, and
              scenario planning.
            </p>
            <p>
              The Service is delivered through a web application accessible via
              modern browsers and is designed for desktop use with mobile
              responsiveness. The platform is hosted on the Internet Computer
              Protocol (ICP) infrastructure, providing decentralized, highly
              available, and cryptographically secured storage and computation.
            </p>
            <p>
              We reserve the right to modify, enhance, or discontinue features
              of the Service at any time, provided we give reasonable notice for
              material changes that may affect your use.
            </p>
          </Section>

          <Section id="subscription" title="3. License & Subscription">
            <p>
              <strong>Subscription Fee:</strong> Access to C-CORE OS is offered
              at <strong>$100 USD per firm per month</strong> ("Subscription
              Fee"), billed monthly in advance. Pricing is subject to change
              with at least 30 days' prior written notice.
            </p>
            <p>
              <strong>Free Trial:</strong> New firms may be offered a free trial
              period as specified at sign-up. During the trial, full access to
              the Service is provided at no charge. At the end of the trial, you
              must provide payment information to continue using the Service. We
              reserve the right to modify or discontinue free trial offers at
              any time.
            </p>
            <p>
              <strong>Auto-Renewal:</strong> Subscriptions automatically renew
              each month unless cancelled before the renewal date. By
              subscribing, you authorize us to charge your payment method on
              file for recurring monthly fees.
            </p>
            <p>
              <strong>Cancellation Policy:</strong> You may cancel your
              subscription at any time through the platform's billing settings
              or by contacting us at dataddgroup@gmail.com. Cancellation takes
              effect at the end of the current billing period. You will retain
              access to the Service until the end of the paid period.
            </p>
            <p>
              <strong>Refund Policy:</strong> Subscription fees are
              non-refundable. We do not provide partial-month refunds. In cases
              of billing errors or exceptional circumstances, refund requests
              may be submitted to dataddgroup@gmail.com and will be reviewed on
              a case-by-case basis.
            </p>
            <p>
              <strong>License Grant:</strong> Subject to these Terms and payment
              of applicable fees, we grant your firm a limited, non-exclusive,
              non-transferable, revocable license to access and use the Service
              for your internal business operations during the subscription
              term.
            </p>
          </Section>

          <Section id="accounts" title="4. User Accounts & Roles">
            <p>
              Each firm account has one or more administrator users responsible
              for managing the firm's subscription, user access, and data. The
              subscribing firm is responsible for all activities that occur
              under its account.
            </p>
            <p>
              <strong>Role Types:</strong> The platform supports multiple user
              roles including Administrator, Project Manager, and Staff. Each
              role has defined permissions and data access scopes enforced by
              the platform. Role assignments are the responsibility of the
              firm's administrator.
            </p>
            <p>
              <strong>Account Security:</strong> You are responsible for
              maintaining the confidentiality of all login credentials for users
              within your firm. You must promptly notify us at
              dataddgroup@gmail.com of any unauthorized access or suspected
              breach.
            </p>
            <p>
              <strong>Authorized Users:</strong> You may only permit individuals
              employed by or contracted to your firm to use the Service. You are
              responsible for ensuring all users comply with these Terms.
            </p>
          </Section>

          <Section id="acceptable-use" title="5. Acceptable Use">
            <p>
              <strong>Permitted Uses:</strong> The Service may be used for
              legitimate business operations of professional services firms
              including consulting, pharma, biotech, architecture, and
              engineering, including but not limited to project tracking, time
              and expense management, invoicing, resource planning, and HR
              administration.
            </p>
            <p>
              <strong>Prohibited Uses:</strong> You may not:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                Use the Service for any unlawful purpose or in violation of any
                applicable law or regulation
              </li>
              <li>
                Reverse engineer, decompile, or attempt to extract the source
                code of the platform
              </li>
              <li>
                Resell, sublicense, or provide access to the Service to third
                parties outside your firm
              </li>
              <li>
                Use the platform to transmit malicious code, spam, or
                unauthorized advertising
              </li>
              <li>
                Interfere with or disrupt the integrity or performance of the
                Service
              </li>
              <li>
                Attempt to gain unauthorized access to any portion of the
                Service or related systems
              </li>
              <li>
                Use automated tools, bots, or scrapers to extract data from the
                platform
              </li>
            </ul>
            <p>
              <strong>Firm Data Ownership:</strong> Your firm owns all data
              entered into the platform, including project records, employee
              information, time entries, expenses, invoices, and documents. We
              do not claim ownership of your data. Data Driven Design Group, LLC
              acts only as a data processor on your behalf.
            </p>
          </Section>

          <Section id="data-ownership" title="6. Data Ownership & Privacy">
            <p>
              <strong>Your Data Belongs to You:</strong> All business data,
              employee records, project information, financial data, and any
              other content you input into C-CORE OS belongs exclusively to your
              firm. We will not sell, license, or share your data with third
              parties except as necessary to operate the Service or as required
              by law.
            </p>
            <p>
              <strong>Export Rights:</strong> You have the right to export your
              firm's data at any time using the platform's built-in export
              features (available to administrators). Data can be exported in
              JSON and CSV formats.
            </p>
            <p>
              <strong>Data on Termination:</strong> Upon cancellation of your
              subscription, your data will be retained for 30 days to allow for
              export. After this period, all firm data will be permanently
              deleted from the platform. We recommend exporting your data before
              cancellation.
            </p>
            <p>
              For details on data collection, processing, and your privacy
              rights, please review our{" "}
              <Link to="/privacy" className="text-accent hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </Section>

          <Section id="icp" title="7. Internet Computer Platform">
            <p>
              C-CORE OS is built on the Internet Computer Protocol (ICP), a
              public blockchain and distributed computing platform developed by
              DFINITY Foundation. This means your data is stored and processed
              across multiple independent nodes in a decentralized network,
              providing:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>
                No single point of failure — data replicated across multiple
                independent nodes
              </li>
              <li>Cryptographic security for all stored data</li>
              <li>
                Data persists through maintenance and temporary service
                interruptions
              </li>
              <li>
                Recovery Point Objective (RPO) of 0 — no data is lost in failure
                scenarios
              </li>
            </ul>
            <p>
              While ICP provides robust infrastructure guarantees, we make no
              warranties regarding the ICP network itself and are not liable for
              failures, changes, or discontinuation of the ICP network by third
              parties.
            </p>
          </Section>

          <Section id="sla" title="8. Service Level">
            <p>
              <strong>Uptime Commitment:</strong> We target 99.5% platform
              availability on a monthly basis, excluding scheduled maintenance.
              Actual availability depends in part on the underlying ICP network
              infrastructure.
            </p>
            <p>
              <strong>Maintenance Windows:</strong> Scheduled maintenance may
              result in temporary service interruptions. We will provide advance
              notice of planned maintenance when possible. Emergency maintenance
              may be performed without prior notice.
            </p>
            <p>
              <strong>No Guarantee of Perfection:</strong> The Service is
              provided on an "as-is" and "as-available" basis. We do not
              guarantee that the Service will be error-free, uninterrupted, or
              free of security vulnerabilities. We will use commercially
              reasonable efforts to resolve issues promptly.
            </p>
          </Section>

          <Section id="liability" title="9. Limitation of Liability">
            <p>
              TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, DATA DRIVEN
              DESIGN GROUP, LLC AND ITS OFFICERS, EMPLOYEES, AGENTS, AND
              LICENSORS SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL,
              SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, INCLUDING BUT NOT
              LIMITED TO LOSS OF PROFITS, LOSS OF DATA, LOSS OF GOODWILL,
              BUSINESS INTERRUPTION, OR COST OF SUBSTITUTE SERVICES.
            </p>
            <p>
              IN NO EVENT SHALL OUR TOTAL LIABILITY TO YOU FOR ALL CLAIMS
              ARISING FROM OR RELATING TO THE SERVICE EXCEED THE TOTAL AMOUNT
              PAID BY YOU FOR THE SERVICE IN THE TWELVE (12) MONTHS IMMEDIATELY
              PRECEDING THE EVENT GIVING RISE TO THE CLAIM.
            </p>
            <p>
              SOME JURISDICTIONS DO NOT ALLOW THE EXCLUSION OR LIMITATION OF
              CERTAIN WARRANTIES OR LIABILITIES, SO SOME OF THE ABOVE
              LIMITATIONS MAY NOT APPLY TO YOU.
            </p>
          </Section>

          <Section id="indemnification" title="10. Indemnification">
            <p>
              You agree to indemnify, defend, and hold harmless Data Driven
              Design Group, LLC, its affiliates, officers, directors, employees,
              and agents from and against any claims, liabilities, damages,
              judgments, awards, losses, costs, expenses, or fees (including
              reasonable attorneys' fees) arising from:
            </p>
            <ul className="list-disc list-inside space-y-1 pl-2">
              <li>Your use of the Service in violation of these Terms</li>
              <li>Your firm's data or content uploaded to the platform</li>
              <li>
                Any violation of applicable law or third-party rights by you or
                your users
              </li>
              <li>
                Any dispute between your firm and one of your employees or
                contractors
              </li>
            </ul>
          </Section>

          <Section id="termination" title="11. Termination">
            <p>
              <strong>Your Right to Cancel:</strong> You may cancel your
              subscription at any time. Cancellation takes effect at the end of
              the current billing period and you retain access to the Service
              until then.
            </p>
            <p>
              <strong>Our Right to Terminate:</strong> We may suspend or
              terminate your access to the Service immediately and without prior
              notice if: (a) you breach these Terms; (b) you fail to pay
              applicable fees; (c) we are required to do so by law; or (d) we
              discontinue the Service.
            </p>
            <p>
              <strong>Data Retention After Cancellation:</strong> Following
              termination, your firm's data will be retained for 30 days. You
              may export your data during this window. After 30 days, all firm
              data will be permanently and irreversibly deleted.
            </p>
            <p>
              Sections that by their nature should survive termination will
              survive, including but not limited to: data ownership, limitation
              of liability, indemnification, and governing law.
            </p>
          </Section>

          <Section id="governing-law" title="12. Governing Law">
            <p>
              These Terms are governed by and construed in accordance with the
              laws of the State of Florida, without regard to its conflict of
              law principles. Data Driven Design Group, LLC is a Florida limited
              liability company.
            </p>
            <p>
              Any dispute arising from these Terms or your use of the Service
              that cannot be resolved informally shall be submitted to binding
              arbitration in Florida, administered under the rules of the
              American Arbitration Association. You waive your right to
              participate in class action lawsuits or class-wide arbitration.
            </p>
          </Section>

          <Section id="contact" title="13. Contact Information">
            <p>
              For questions about these Terms, billing inquiries, or legal
              notices, contact us at:
            </p>
            <div className="bg-muted/40 rounded-lg p-4 mt-3 space-y-1">
              <p className="font-semibold text-foreground">
                Data Driven Design Group, LLC
              </p>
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
                Billing:{" "}
                <a
                  href="mailto:dataddgroup@gmail.com"
                  className="text-accent hover:underline"
                >
                  dataddgroup@gmail.com
                </a>
              </p>
              <p>
                Support:{" "}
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
              rights reserved. These Terms of Service were last updated on{" "}
              {LAST_UPDATED}.
            </p>
            <p className="mt-1">
              Also see our{" "}
              <Link to="/privacy" className="text-accent hover:underline">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
