import type { Metadata } from "next";
import { ExperimentLanding } from "./experiment-landing";

export const metadata: Metadata = {
  title: "Early Access & Validation",
  description: "Explore this offer and register your interest directly with the team.",
};

export default async function PublicExperimentPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <ExperimentLanding slug={slug} />;
}
