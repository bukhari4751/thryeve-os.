"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Send } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { errorMessage } from "@/lib/utils";

export function PublicEnquiryForm({
  defaultAudience = "entrepreneur",
  defaultInterest = "",
  compact = false,
}: {
  defaultAudience?: "entrepreneur" | "customer" | "partner" | "other";
  defaultInterest?: string;
  compact?: boolean;
}) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [audience, setAudience] = useState<string>(defaultAudience);
  const [interest, setInterest] = useState(defaultInterest);
  const [city, setCity] = useState("");
  const [message, setMessage] = useState("");
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim()) return setError("Please enter your full name.");
    if (!email.trim() && !phone.trim()) return setError("Please provide an email address or phone number.");
    if (!consent) return setError("Please confirm consent so our team can contact you.");

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("submit_public_enquiry", {
        p_name: fullName.trim(),
        p_email: email.trim() || null,
        p_phone: phone.trim() || null,
        p_audience: audience,
        p_interest: interest.trim() || null,
        p_city: city.trim() || null,
        p_message: message.trim() || null,
        p_consent: consent,
      });
      if (rpcError) throw rpcError;
      setSubmitted(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="rounded-2xl border border-green/30 bg-green/8 p-6 text-center">
        <CheckCircle2 className="mx-auto size-10 text-green" />
        <h3 className="mt-3 font-display text-lg font-semibold">Enquiry recorded</h3>
        <p className="mt-1 text-sm text-muted">
          Thank you, {fullName}. Your enquiry has been saved securely in our system. You can also create a free workspace right now to get started immediately.
        </p>
        <Button
          variant="secondary"
          size="sm"
          className="mt-4"
          onClick={() => {
            setSubmitted(false);
            setFullName("");
            setEmail("");
            setPhone("");
            setMessage("");
          }}
        >
          Submit another enquiry
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className={compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-4 sm:grid-cols-2"}>
        <Field label="Full name *">
          <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your name" required />
        </Field>
        <Field label="I am a">
          <Select value={audience} onChange={(e) => setAudience(e.target.value)}>
            <option value="entrepreneur">Entrepreneur / MSME Founder</option>
            <option value="customer">Existing Business / Client</option>
            <option value="partner">Partner / Advisor / Institution</option>
            <option value="other">Other</option>
          </Select>
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email">
          <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
        </Field>
        <Field label="Phone">
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Business / Sector Interest">
          <Input value={interest} onChange={(e) => setInterest(e.target.value)} placeholder="e.g. Cloud Kitchen, Packaging, EV Service" />
        </Field>
        <Field label="City / State">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Pune, Maharashtra" />
        </Field>
      </div>
      {!compact && (
        <Field label="What are you planning to build or achieve?">
          <Textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Share your stage, goals, or questions…" />
        </Field>
      )}
      <label className="flex items-start gap-2.5 text-xs text-muted">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 size-4 rounded border-line accent-violet"
        />
        <span>I consent to Thryeve OS storing my details to respond to this enquiry in accordance with the Privacy Policy.</span>
      </label>
      {error && <p className="rounded-xl border border-rose/30 bg-rose/10 px-3 py-2 text-xs text-rose">{error}</p>}
      <Button type="submit" loading={submitting} icon={<Send className="size-4" />} className="w-full sm:w-auto">
        Send enquiry
      </Button>
    </form>
  );
}
