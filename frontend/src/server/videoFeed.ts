import "server-only";
import { serverRequest } from "./session";
import type { VideoFeed } from "@/types";

export async function fetchVideoFeed(filter: string): Promise<VideoFeed | null> {
  return (await serverRequest<VideoFeed>("posts?" + filter, true)).data;
}
