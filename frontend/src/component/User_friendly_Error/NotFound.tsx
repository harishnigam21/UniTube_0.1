import Recovery from "./Recovery";

export default function NotFound() {
  return <Recovery variant="missing" title="This page is unavailable" description="The link may be incorrect or the content may have been removed." />;
}
