import { configureStore } from "@reduxjs/toolkit";
import videos from "./Slices/videoSlice";
import user from "./Slices/userSlice";
import channels from "./Slices/channelSlice";

import type { UserInfo } from "../types";

export const makeStore = (initialUser?: UserInfo | null) => configureStore({
  reducer: { videos, user, channels },
  preloadedState: initialUser ? { user: { userInfo: initialUser, loginStatus: true } } : undefined,
});
export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
