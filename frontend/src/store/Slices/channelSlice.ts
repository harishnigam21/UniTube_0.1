import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { ChannelDetail, ChannelSummary, ChannelTab, VideoSummary } from "@/types";

interface ChannelState {
  items: ChannelSummary[];
  selectedItems: ChannelDetail | null;
}

const initialState: ChannelState = { items: [], selectedItems: null };
const channelSlice = createSlice({
  name: "channel",
  initialState,
  reducers: {
    setChannel: (state, action: PayloadAction<{ items: ChannelSummary[] }>) => {
      state.items = action.payload.items;
    },
    setSelectedChannel: (state, action: PayloadAction<{ items: ChannelDetail | null }>) => {
      state.selectedItems = action.payload.items;
    },
    deleteSelectedChannelItem: (state, action: PayloadAction<{ id: string; type: string }>) => {
      const channel = state.selectedItems;
      if (!channel) return;
      const { id, type } = action.payload;
      const group = channel[type as keyof ChannelDetail];
      if (group && typeof group === "object" && "posts" in group) {
        group.posts = group.posts.filter((post) => post._id !== id);
      }
      channel.posts = channel.posts.filter((post) => post._id !== id);
      const total = channel.totalPosts?.[0];
      if (total && total.count > 0) total.count -= 1;
    },
    updateSelectedChannelItem: (state, action: PayloadAction<{ data: VideoSummary }>) => {
      const channel = state.selectedItems;
      if (!channel) return;
      const updated = action.payload.data;
      const group = channel[updated.type as keyof ChannelDetail];
      if (group && typeof group === "object" && "posts" in group) {
        group.posts = group.posts.map((post) => post._id === updated._id ? updated : post);
      }
      channel.posts = channel.posts.map((post) => post._id === updated._id ? updated : post);
    },
    addChannel: (state, action: PayloadAction<{ item: ChannelSummary }>) => {
      state.items.push(action.payload.item);
    },
    deleteChannel: (state, action: PayloadAction<{ id: string }>) => {
      state.items = state.items.filter((item) => item._id !== action.payload.id);
    },
    appendChannelPosts: (state, action: PayloadAction<{ id: string; tab: ChannelTab; expectedCursor: string; posts: VideoSummary[]; nextCursor: string | null }>) => {
      const { id, tab, expectedCursor, posts, nextCursor } = action.payload;
      const channel = state.selectedItems;
      const group = channel?.[tab];
      if (channel?._id !== id || !group || group.nextCursor !== expectedCursor) return;
      const existing = new Set(group.posts.map((post) => post._id));
      group.posts.push(...posts.filter((post) => !existing.has(post._id)));
      group.nextCursor = nextCursor;
    },
    updateSelectedChannelSubscribe: (state, action: PayloadAction<{ id: string; count: number; status: boolean }>) => {
      const channel = state.selectedItems;
      if (!channel || channel._id !== action.payload.id) return;
      channel.subscribers = action.payload.count;
      channel.isSubscribed = action.payload.status;
    },
  },
});

export const {
  setChannel, addChannel, deleteChannel, setSelectedChannel, updateSelectedChannelSubscribe,
  deleteSelectedChannelItem, updateSelectedChannelItem, appendChannelPosts,
} = channelSlice.actions;
export default channelSlice.reducer;
