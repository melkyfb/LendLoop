export function toolPath(id: string) {
  return process.env.NEXT_PUBLIC_PAGES === "true"
    ? "/tool/?id=" + encodeURIComponent(id)
    : "/tools/" + id;
}
