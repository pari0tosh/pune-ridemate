import { createFileRoute } from "@tanstack/react-router";
import { TrustPageLayout } from "@/components/TrustPageLayout";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [{ title: "Terms of Use — Pune RideMate" }],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <TrustPageLayout title="Terms of Use" subtitle="Plain-language terms for using Pune RideMate.">
      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          1. Cost-sharing only, not a taxi service
        </h2>
        <p>
          Pune RideMate only helps commuters coordinate shared rides. We do not operate vehicles,
          employ drivers, book cabs, or process payments. Do not use RideMate for commercial taxi or
          profit-making transport.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          2. Eligibility &amp; account responsibility
        </h2>
        <p>
          You must be 18 or older to use RideMate. You are responsible for keeping your 6-digit PIN
          private and for all activity under your account.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">3. Prohibited behaviour</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Posting fake rides, spam, or misleading routes/times.</li>
          <li>
            Harassment, discrimination, or sharing someone else&apos;s contact details without
            consent.
          </li>
          <li>Repeatedly cancelling or no-showing after accepting a co-rider.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          4. No guarantee &amp; liability limits
        </h2>
        <p>
          RideMate is provided as-is. We cannot guarantee ride availability, route matches,
          punctuality, or the accuracy of user-provided details. You ride at your own discretion and
          risk.
        </p>
      </section>
    </TrustPageLayout>
  );
}
