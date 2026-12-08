import ProfileForm from "@/component/library/ProfileForm";
import { serverRequest } from "@/server/session";
import { pageRequestError } from "@/server/pageRequestError";
import type { UserInfo } from "@/types";

export default async function Page() {
  const session = await serverRequest<{ userInfo: UserInfo }>("session");
  if (!session.data) pageRequestError(session.status, "/profile");
  return <ProfileForm user={session.data.userInfo} />;
}
