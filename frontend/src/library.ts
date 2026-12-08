import type { VideoSummary } from "@/types";

export const libraryTitles = {
  history: "Watch history",
  playlists: "Playlists",
  "watch-later": "Watch later",
  liked: "Liked videos",
  videos: "Your videos",
  playlist: "Playlist",
};
export type LibrarySection = keyof typeof libraryTitles;
export interface PlaylistSummary { _id: string; title: string; count: number }
export interface LibraryPage {
  items: VideoSummary[];
  page: number;
  hasMore: boolean;
  playlist?: Pick<PlaylistSummary, "_id" | "title">;
}
export interface SaveOptions {
  watchLater: boolean;
  playlists: Array<Pick<PlaylistSummary, "_id" | "title"> & { saved: boolean }>;
}
