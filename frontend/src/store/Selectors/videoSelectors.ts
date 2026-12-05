import { createSelector } from "@reduxjs/toolkit";
import type { RootState } from "../Store";

export const selectRecommendations = createSelector(
  [
    (state: RootState) => state.videos.items,
    (_state: RootState, tags: string[]) => tags,
    (_state: RootState, _tags: string[], id: string) => id,
  ],
  (items, tags, id) => {
    const otherVideos = items.filter((item) => item._id !== id && item.type === "video");
    const matches = otherVideos.filter((item) => item.tags?.some((tag) => tags?.includes(tag)));
    return matches.length ? matches : otherVideos;
  },
);
