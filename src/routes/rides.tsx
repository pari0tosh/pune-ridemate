import { createFileRoute } from "@tanstack/react-router";
import { RideExperience } from "@/components/RideExperience";

export const Route = createFileRoute("/rides")({
  validateSearch: (search: Record<string, unknown>) => ({
    all: search["all"] === true || search["all"] === "true",
  }),
  head: () => ({
    meta: [
      { title: "Available rides — Pune RideMate" },
      {
        name: "description",
        content:
          "See live Pune rides, request to join, and coordinate in the in-app chat with your number kept private.",
      },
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
