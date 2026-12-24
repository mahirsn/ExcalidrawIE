import { getLatestVersion } from "../native";

/** by its number: the repository may be renamed */
const RELEASES = "https://api.github.com/repositories/1505933091/releases/tags";

export type Release = { version: string; changes: string[] };

/** What changed, from the release notes (.github/workflows/ie-android.yml). */
const changesOf = (notes: string) =>
  notes
    .split("### Download")[0]
    .split("\n")
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2).trim());

/** Only nice to have, as GitHub's API is often used up on mobile networks. */
const fetchChanges = async (version: string) => {
  try {
    const response = await fetch(`${RELEASES}/v${version}`, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return response.ok ? changesOf(String((await response.json()).body)) : [];
  } catch {
    return [];
  }
};

export const fetchLatestRelease = async (): Promise<Release> => {
  const version = await getLatestVersion();
  if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`Not a version: ${version}`);
  }
  return { version, changes: await fetchChanges(version) };
};

export const isNewer = (version: string, than: string) => {
  const a = version.split(".").map(Number);
  const b = than.split(".").map(Number);
  const i = a.findIndex((part, index) => part !== b[index]);
  return i >= 0 && a[i] > (b[i] ?? 0);
};
