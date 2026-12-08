import { notFound } from "next/navigation";
import LibraryContent from "@/component/library/LibraryContent";
import { libraryTitles, type LibraryPage, type LibrarySection, type PlaylistSummary } from "@/library";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";

export default async function Page({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ id?: string; page?: string }>;
}) {
  const { section } = await params;
  if (!Object.hasOwn(libraryTitles, section)) notFound();
  const query = await searchParams;
  const search = new URLSearchParams();
  if (typeof query.id === "string" && section === "playlist") search.set("id", query.id);
  if (typeof query.page === "string") search.set("page", query.page);
  const path = "/library/" + section + (search.size ? "?" + search.toString() : "");
  if (section === "playlists") {
    const result = await serverRequest<{ items: PlaylistSummary[] }>("library/playlists");
    if (!result.data) pageRequestError(result.status, path);
    return <LibraryContent key={path} section="playlists" playlists={result.data.items} />;
  }
  const result = await serverRequest<LibraryPage>(path.slice(1));
  if (!result.data) pageRequestError(result.status, path);
  return <LibraryContent key={path} section={section as Exclude<LibrarySection, "playlists">} data={result.data} />;
}
