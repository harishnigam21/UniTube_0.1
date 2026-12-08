import Main from "@/component/studio/Main";
import type { CreatorDashboard } from "@/creatorDashboard";
import { pageRequestError } from "@/server/pageRequestError";
import { serverRequest } from "@/server/session";

export default async function StudioPage({ searchParams }: { searchParams: Promise<{ channel?: string | string[] }> }) {
  const { channel } = await searchParams;
  const query = typeof channel === "string" ? "?channel=" + encodeURIComponent(channel) : "";
  const result = await serverRequest<CreatorDashboard>("creator/dashboard" + query);
  if (!result.data) pageRequestError(result.status, "/studio" + query);
  return <Main dashboard={result.data} />;
}
