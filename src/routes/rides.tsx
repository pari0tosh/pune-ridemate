import { createFileRoute } from "@tanstack/react-router";
import { RideExperience } from "@/components/RideExperience";

export const Route = createFileRoute("/rides")({
  validateSearch: (search: Record<string, unknown>) => ({ all: search["all"] === true || search["all"] === "true" }),
  head: () => ({
    meta: [
      { title: "Available rides — Pune RideMate" },
      { name: "description", content: "See real ongoing Pune rides and contact commuters directly on WhatsApp or by phone." },
      { property: "og:title", content: "Available rides — Pune RideMate" },
      { property: "og:description", content: "Find real commuters heading your way across Pune." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RidesPage,
});

function RidesPage() {
  const { all } = Route.useSearch();
  return <RideExperience results showAll={all} />;
}
