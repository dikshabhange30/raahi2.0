import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MapPin, ShieldCheck, Clock } from 'lucide-react';
import Card from '../../components/ui/Card';

const BUSINESS_INFO = {
  brand: 'Raahi',
  legalName: 'Raahi Community Platform', // Replace with your registered entity / proprietor name for KYC
  supportEmail: 'dikshabhange5@gmail.com',      // Replace with your active support email
  address: 'Pune, Maharashtra, India',   // Replace with full operating address for Razorpay Live KYC
  lastUpdated: 'December 2026',
};

function LegalShell({ eyebrow, title, children }) {
  return (
    <div className="min-h-screen bg-old-paper text-deep-jamun">
      <div className="mx-auto max-w-3xl px-4 py-10 space-y-6">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-coffee-brown hover:text-deep-jamun"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to {BUSINESS_INFO.brand}
        </Link>

        <Card className="space-y-6">
          <div className="border-b border-sandstone pb-4 space-y-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
              {eyebrow}
            </p>
            <h1 className="font-display text-3xl font-semibold text-deep-jamun">
              {title}
            </h1>
            <p className="text-xs text-coffee-brown">
              Last updated: {BUSINESS_INFO.lastUpdated} • Operated by{' '}
              {BUSINESS_INFO.legalName}
            </p>
          </div>

          <div className="space-y-5 text-sm text-deep-jamun/90 leading-relaxed">
            {children}
          </div>

          <div className="border-t border-sandstone pt-4 flex flex-wrap gap-4 text-xs font-medium text-terracotta">
            <Link to="/terms" className="hover:underline">Terms &amp; Conditions</Link>
            <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
            <Link to="/refund-policy" className="hover:underline">Refund &amp; Cancellation Policy</Link>
            <Link to="/guidelines" className="hover:underline">Community Guidelines</Link>
            <Link to="/contact" className="hover:underline">Contact Us</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <LegalShell eyebrow="Legal Agreement" title="Terms & Conditions">
      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          1. Eligibility &amp; Accounts
        </h2>
        <p>
          You must be at least 18 years old and provide a valid, verified email
          address to create an account on {BUSINESS_INFO.brand}. You are
          responsible for keeping your login credentials and OTP codes
          confidential.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          2. Free &amp; Paid Capacity Passes
        </h2>
        <p>
          Every verified account includes free community capacity (up to 4
          created communities and 6 joined communities). Optional paid passes
          billed in Indian Rupees (INR) through Razorpay add extra creator or
          joiner slots for the selected monthly or yearly billing period.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          3. Acceptable Use &amp; Safety
        </h2>
        <p>
          Harassment, impersonation, hate speech, spam, unsolicited promotions,
          or bypassing community eligibility and privacy controls is strictly
          prohibited and may result in immediate community removal or account
          suspension.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          4. Governing Law
        </h2>
        <p>
          These terms are governed by the laws of India, with jurisdiction in
          the courts of Pune, Maharashtra.
        </p>
      </section>
    </LegalShell>
  );
}

export function PrivacyPage() {
  return (
    <LegalShell eyebrow="Data Protection" title="Privacy Policy">
      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          1. Information We Collect
        </h2>
        <p>
          We collect only the information needed to operate {BUSINESS_INFO.brand}:
          your name, email address, city, language preferences, interests,
          gender (kept private by default and used solely for community
          eligibility), uploaded profile or community cover photos, and
          community messages.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          2. Payments &amp; Third-Party Services
        </h2>
        <p>
          Subscription payments are processed securely by Razorpay. We never
          store your card numbers, CVV, or UPI PINs on our servers. Uploaded
          images have EXIF/GPS metadata stripped before storage.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          3. Your Privacy Rights &amp; Data Deletion
        </h2>
        <p>
          In accordance with India&apos;s Digital Personal Data Protection (DPDP)
          framework, you may request access to, correction of, or permanent
          deletion of your personal data at any time by writing to{' '}
          <a
            href={`mailto:${BUSINESS_INFO.supportEmail}`}
            className="font-semibold text-terracotta hover:underline"
          >
            {BUSINESS_INFO.supportEmail}
          </a>
          .
        </p>
      </section>
    </LegalShell>
  );
}

export function RefundPolicyPage() {
  return (
    <LegalShell eyebrow="Billing Transparency" title="Refund & Cancellation Policy">
      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          1. Subscription Cancellation
        </h2>
        <p>
          You can cancel auto-renewal of any monthly or yearly capacity pass at
          any time from the <strong>Subscriptions</strong> page inside your
          account. Your extra slots remain active until the end of the current
          paid billing cycle, and no existing communities or memberships are
          ever deleted when a pass expires.
        </p>
      </section>

      <section className="space-y-1.5">
        <h2 className="font-display text-lg font-semibold text-deep-jamun">
          2. Refund Eligibility &amp; Timeline
        </h2>
        <p>
          Duplicate charges, accidental renewals, or technical billing errors
          reported within <strong>7 days</strong> of payment are eligible for a
          full refund. To request a refund, email{' '}
          <a
            href={`mailto:${BUSINESS_INFO.supportEmail}`}
            className="font-semibold text-terracotta hover:underline"
          >
            {BUSINESS_INFO.supportEmail}
          </a>{' '}
          with your invoice number and registered email address.
        </p>
        <p>
          Once approved, refunds are initiated immediately via Razorpay and
          credited back to your original payment method (UPI, card, or bank
          account) within <strong>5–7 business days</strong>.
        </p>
      </section>
    </LegalShell>
  );
}

export function GuidelinesPage() {
  return (
    <LegalShell eyebrow="Safe Circles" title="Community Guidelines">
      <ul className="list-disc pl-5 space-y-2.5">
        <li>
          <strong>Respect Privacy &amp; Consent:</strong> Private 1-on-1 chat
          requests are strictly limited to members of the same group and must
          be accepted by the recipient before messaging begins.
        </li>
        <li>
          <strong>Keep Circles Authentic:</strong> Share genuine local advice,
          meetups, and recommendations. Spam, scams, and fake listings will be
          removed.
        </li>
        <li>
          <strong>Respect Community Boundaries:</strong> Honor each circle&apos;s
          stated rules, language, city focus, and gender-eligibility settings.
        </li>
        <li>
          <strong>Report Issues Promptly:</strong> Use the in-app Report and
          Block buttons to notify community moderators or Raahi Platform Safety.
        </li>
      </ul>
    </LegalShell>
  );
}

export function ContactPage() {
  return (
    <LegalShell eyebrow="Support & Grievance" title="Contact Us">
      <p>
        Have a question about your account, a billing invoice, a safety report,
        or a data privacy request? Reach our support and grievance team directly:
      </p>

      <div className="grid gap-4 sm:grid-cols-2 pt-2">
        <div className="rounded-xl border border-sandstone bg-old-paper/60 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-terracotta">
            <Mail className="h-4 w-4" />
            Email Support
          </div>
          <p className="font-semibold text-deep-jamun">
            {BUSINESS_INFO.supportEmail}
          </p>
          <p className="text-xs text-coffee-brown">
            Billing, refunds, safety reports &amp; privacy requests.
          </p>
        </div>

        <div className="rounded-xl border border-sandstone bg-old-paper/60 p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sage-olive">
            <Clock className="h-4 w-4" />
            Response Time
          </div>
          <p className="font-semibold text-deep-jamun">Within 24–48 Hours</p>
          <p className="text-xs text-coffee-brown">
            Monday to Saturday, 10:00 AM – 6:00 PM IST.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-sandstone bg-old-paper/60 p-4 space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-deep-jamun">
          <MapPin className="h-4 w-4 text-terracotta" />
          Operating Address
        </div>
        <p className="text-sm font-medium text-deep-jamun">
          {BUSINESS_INFO.legalName} — {BUSINESS_INFO.address}
        </p>
      </div>

      <div className="flex items-center gap-2 text-xs text-coffee-brown pt-1">
        <ShieldCheck className="h-4 w-4 text-sage-olive shrink-0" />
        <span>
          Grievance Officer inquiries can be addressed to{' '}
          {BUSINESS_INFO.supportEmail} with &ldquo;Grievance&rdquo; in the subject line.
        </span>
      </div>
    </LegalShell>
  );
}