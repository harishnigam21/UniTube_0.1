import SettingsForm from "@/component/library/SettingsForm";
import { pageRequestError } from "@/server/pageRequestError";
import { serverRequest } from "@/server/session";

export default async function Page() {
  const result = await serverRequest<{ historyPaused: boolean }>("settings");
  if (!result.data) pageRequestError(result.status, "/settings");
  return <SettingsForm initialPaused={result.data.historyPaused} />;
}
