import { backendHost, stillThumbnailUrl } from "@/config";

export default function VideoPlayer({ url, poster }: { url: string; poster?: string }) {
  return (
    <video
      className="watch-player w-full aspect-video bg-black"
      src={backendHost + "/" + url}
      poster={poster ? stillThumbnailUrl(poster) : undefined}
      controls
      playsInline
      preload="metadata"
    />
  );
}
