import { createFileRoute } from "@tanstack/react-router";
import { TrustPageLayout } from "@/components/TrustPageLayout";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [{ title: "Privacy Policy — Pune RideMate" }],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <TrustPageLayout
      title="Privacy Policy"
      subtitle="What we collect, how your mobile number stays private, and how data is retained."
    >
      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">What we collect</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            Account details: your mobile number, hashed 6-digit PIN, display name, avatar, and
            optional gender.
          </li>
          <li>
            Ride details: pickup/destination areas, departure time, vehicle type, seats, and
            optional notes.
          </li>
          <li>In-app chat messages, join requests, blocks, and safety reports.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">Your mobile number stays private</h2>
        <p>
          Your mobile number is used only as your account identifier and is never shown to other
          riders or returned in ride queries. Only your display name and avatar are shown on rides
          and requests.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">
          Number + PIN &amp; verification status
        </h2>
        <p>
          Your 6-digit PIN is hashed by Supabase Auth and never stored in plain text. Mobile numbers
          are not OTP-verified yet.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold text-foreground">Retention &amp; deletion</h2>
        <p>
          Expired rides are hidden from public search after 1 hour. Chat messages are retained for
          safety and dispute review. To request account deletion, email{" "}
          <span className="font-medium text-foreground">support@ridemate.example</span>.
        </p>
      </section>
    </TrustPageLayout>
  );
}
