import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { CommentData, VideoDetail, VideoSummary } from "@/types";

interface VideoState {
  items: VideoSummary[];
  itemsCategories: string[];
  selectedItem: VideoDetail | null;
  selectedItemComment: CommentData[];
}

const initialState: VideoState = {
  items: [],
  itemsCategories: [],
  selectedItem: null,
  selectedItemComment: [],
};

function findComment(comments: CommentData[], id: string): CommentData | undefined {
  for (const comment of comments) {
    if (comment._id === id) return comment;
    const reply = comment.replies && findComment(comment.replies, id);
    if (reply) return reply;
  }
}

function removeComment(comments: CommentData[], id: string): CommentData[] {
  return comments.filter((comment) => comment._id !== id).map((comment) =>
    comment.replies ? { ...comment, replies: removeComment(comment.replies, id) } : comment,
  );
}

const videoSlice = createSlice({
  name: "videos",
  initialState,
  reducers: {
    setItems: (state, action: PayloadAction<{ posts: VideoSummary[] }>) => {
      state.items = action.payload.posts;
    },
    setCategories: (state, action: PayloadAction<{ categories: string[] }>) => {
      state.itemsCategories = ["All", ...action.payload.categories.filter((category) => category !== "All")];
    },
    setSelectedItem: (state, action: PayloadAction<{ selectedItem: VideoDetail | null }>) => {
      state.selectedItem = action.payload.selectedItem;
    },
    setSelectedItemComment: (state, action: PayloadAction<{ selectedItemComment: CommentData[] }>) => {
      state.selectedItemComment = action.payload.selectedItemComment;
    },
    addItemComment: (state, action: PayloadAction<{ newComment: CommentData }>) => {
      const { newComment } = action.payload;
      if (!newComment.parent_id) {
        state.selectedItemComment.unshift(newComment);
        return;
      }
      const parent = findComment(state.selectedItemComment, newComment.parent_id);
      if (parent) (parent.replies ??= []).unshift(newComment);
    },
    deleteItemComment: (state, action: PayloadAction<{ commentIdToDelete: string }>) => {
      state.selectedItemComment = removeComment(state.selectedItemComment, action.payload.commentIdToDelete);
    },
    updateItemComment: (state, action: PayloadAction<{ commentId: string; updatedText: string }>) => {
      const comment = findComment(state.selectedItemComment, action.payload.commentId);
      if (comment) comment.commentText = action.payload.updatedText;
    },
  },
});

export const {
  setItems, setCategories, setSelectedItem, setSelectedItemComment,
  addItemComment, deleteItemComment, updateItemComment,
} = videoSlice.actions;
export default videoSlice.reducer;
