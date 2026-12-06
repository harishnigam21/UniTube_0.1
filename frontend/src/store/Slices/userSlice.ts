import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { UserInfo } from "@/types";

const guest: UserInfo = { _id: "", firstname: "", lastname: "", channels: [], subscription: [] };
const userSlice = createSlice({
  name: "user",
  initialState: { userInfo: guest, loginStatus: false },
  reducers: {
    newUser: (state, action: PayloadAction<{ userInfo: UserInfo }>) => {
      state.userInfo = action.payload.userInfo;
    },
    updatePicture: (state, action: PayloadAction<string>) => {
      state.userInfo.pic = action.payload;
    },
    updateChannel: (state, action: PayloadAction<{ id: string }>) => {
      state.userInfo.channels.push(action.payload.id);
    },
    deleteChannelID: (state, action: PayloadAction<{ id: string }>) => {
      state.userInfo.channels = state.userInfo.channels.filter((id) => id !== action.payload.id);
    },
    changeLoginStatus: (state, action: PayloadAction<{ status: boolean }>) => {
      state.loginStatus = action.payload.status;
      if (!action.payload.status) state.userInfo = guest;
    },
  },
});

export const { newUser, updatePicture, updateChannel, deleteChannelID, changeLoginStatus } = userSlice.actions;
export default userSlice.reducer;
