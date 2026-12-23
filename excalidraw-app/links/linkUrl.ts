/** Addresses a link may lead to; files come from anywhere. */
const SCHEMES = ["http:", "https:", "mailto:", "tel:"];

export const safeUrl = (address: unknown) => {
  if (typeof address !== "string") {
    return null;
  }
  try {
    const url = new URL(address);
    return SCHEMES.includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

/** Short enough to read before it is opened: its host is never cut off. */
export const urlLabel = (address: string) => {
  const url = new URL(address);
  if (!url.host) {
    return decodeURIComponentSafely(url.pathname);
  }
  const rest = decodeURIComponentSafely(url.pathname + url.search);
  const path = rest === "/" ? "" : rest;
  return url.host + (path.length > 24 ? `${path.slice(0, 23)}…` : path);
};

const decodeURIComponentSafely = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};
