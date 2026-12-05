import Recovery from "./Recovery";

export default function BadRequest() {
  return <Recovery variant="request" title="This request couldn’t be completed" description="Check the link or return to Home to find what you were looking for." />;
}
