import { createFileRoute } from "@tanstack/react-router";
import { TrustPageLayout } from "@/components/TrustPageLayout";

export const Route = createFileRoute("/how-it-works")({
  head: () => ({
    meta: [{ title: "How It Works — Pune RideMate" }],
  }),
  component: HowItWorksPage,
});

function HowItWorksPage() {
  return (
    <TrustPageLayout
      title="How It Works"
      subtitle="Free commuter ride-sharing across Pune — no sign-up forms, no commission, and private phone numbers."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">1. Post or search your route</h2>
        <p>
          Enter your Pune pickup area, destination, and departure time. Search for commuters heading
          the same way or post your own ride with your vehicle type and available seats.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          2. Request to join &amp; get accepted
        </h2>
        <p>
          Tap <strong>Request to join</strong> on a matching ride. Your mobile number is never shown
          publicly. Once the ride owner accepts your request, an in-app chat opens between the two
          of you.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          3. Book the cab &amp; split the fare
        </h2>
        <p>
          Pune RideMate is free for commuters and does not book cabs or process payments. Riders
          book their own cab (Ola, Uber, Rapido, or auto) and split the fare directly via UPI or
          cash.
        </p>
      </section>

      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-base font-bold text-foreground">Good-faith etiquette</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Agree on how you will split the fare, tolls, and parking before the ride starts.</li>
          <li>Share the exact pickup landmark in chat and arrive on time.</li>
          <li>
            If your plans change, cancel your request or ride as early as possible so others
            aren&apos;t stranded.
          </li>
        </ul>
      </section>
    </TrustPageLayout>
  );
}
