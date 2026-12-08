import Main from "@/component/studio/Main";
import type { CreatorDashboard } from "@/creatorDashboard";
import { pageRequestError } from "@/server/pageRequestError";
import { serverRequest } from "@/server/session";

export default async function StudioPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["channel", "post", "type", "from", "to"]) {
    const value = params[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  const query = filters.size ? "?" + filters.toString() : "";
  const result = await serverRequest<CreatorDashboard>("creator/dashboard" + query);
  if (!result.data) pageRequestError(result.status, "/studio" + query);
  return <Main dashboard={result.data} />;
}
