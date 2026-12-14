import { HomepageClient } from "@/components/homepage-client";
import { fetchHomepageContent } from "@/lib/homepage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const { content, isSignedIn } = await fetchHomepageContent();
  return <HomepageClient content={content} isSignedIn={isSignedIn} />;
}
