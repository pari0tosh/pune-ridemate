import { createFileRoute } from "@tanstack/react-router";
import { RideExperience } from "@/components/RideExperience";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Pune RideMate — share your cab across Pune" },
      {
        name: "description",
        content:
          "Find commuters heading your way in Pune, chat in the app, and split a Rapido, Ola or Uber.",
      },
      { property: "og:title", content: "Pune RideMate — share your cab across Pune" },
      {
        property: "og:description",
        content: "Find commuters heading your way in Pune and split the fare.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  return <RideExperience />;
}
