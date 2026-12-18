import { createFileRoute } from "@tanstack/react-router";
import { TrustPageLayout } from "@/components/TrustPageLayout";

export const Route = createFileRoute("/safety")({
  head: () => ({
    meta: [{ title: "Safety — Pune RideMate" }],
  }),
  component: SafetyPage,
});

function SafetyPage() {
  return (
    <TrustPageLayout
      title="Safety Guidelines"
      subtitle="Practical steps to stay safe while sharing rides with fellow Pune commuters."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">Meet at public pickup points</h2>
        <p>
          Always choose a well-lit, busy public landmark (main road gates, metro stations, IT park
          entrances) as your meeting point rather than isolated streets.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          Verify the vehicle &amp; share your trip
        </h2>
        <p>
          Before getting in, check the cab&apos;s license plate and driver details against the
          booking app. Share your live trip link from the cab app with a family member or friend.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">Important: self-declared profiles</h2>
        <p>
          Gender preferences (such as Women-only or Men-only rides) are{" "}
          <strong>self-declared</strong> and not ID-verified. Mobile numbers are not OTP-verified
          yet. Always use your own judgment before riding with someone new.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">Report, block, or cancel anytime</h2>
        <p>
          Inside any chat, you can report a user or block them immediately — blocking hides their
          rides and prevents further messages. You can cancel a ride or leave a request at any time
          if something feels off.
        </p>
      </section>

      <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
        <h2 className="text-base font-bold text-foreground">Need help?</h2>
        <p>
          For safety reports or account issues, contact{" "}
          <span className="font-medium text-foreground">support@ridemate.example</span>.
        </p>
      </section>
    </TrustPageLayout>
  );
}
