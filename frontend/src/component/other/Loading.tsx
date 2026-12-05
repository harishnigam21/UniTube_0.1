export default function Loading({ small = false }: { small?: boolean }) {
  return <span className={small ? "loading-spinner loading-spinner-small" : "loading-spinner"} aria-hidden="true" />;
}
