/** The notes of a list in their order, in groups of their days. */
import type { DocumentMeta } from "./model";

export type Sort = "updated" | "opened" | "created" | "title";
type Meta = Pick<
  DocumentMeta,
  "title" | "favorite" | "updatedAt" | "openedAt" | "createdAt"
>;
export type Group<T> = {
  /** the first moment of a month, or what else they have in common */
  of: "favorites" | "today" | "yesterday" | "week" | number | null;
  items: T[];
};

const timeOf = (meta: Meta, by: Sort) =>
  by === "opened"
    ? meta.openedAt
    : by === "created"
    ? meta.createdAt
    : meta.updatedAt;

const dayOf = (time: number, now: number): Group<Meta>["of"] => {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const daysAgo = (days: number) => {
    const day = new Date(midnight);
    // by the calendar: a day may have 23 hours
    day.setDate(day.getDate() - days);
    return day.getTime();
  };
  if (time >= daysAgo(0)) {
    return "today";
  }
  if (time >= daysAgo(1)) {
    return "yesterday";
  }
  if (time >= daysAgo(6)) {
    return "week";
  }
  const month = new Date(time);
  return new Date(month.getFullYear(), month.getMonth()).getTime();
};

export const arrangeList = <T extends Meta>(
  metas: readonly T[],
  by: Sort,
  { pinned, grouped }: { pinned: boolean; grouped: boolean },
  now = Date.now(),
): Group<T>[] => {
  const sorted = [...metas].sort((a, b) =>
    by === "title"
      ? a.title.localeCompare(b.title, undefined, { numeric: true })
      : timeOf(b, by) - timeOf(a, by),
  );
  const top = pinned ? sorted.filter(({ favorite }) => favorite) : [];
  const rest = pinned ? sorted.filter(({ favorite }) => !favorite) : sorted;
  // names have no days
  if (!grouped || by === "title") {
    return top.length + rest.length
      ? [{ of: null, items: [...top, ...rest] }]
      : [];
  }
  const groups: Group<T>[] = top.length
    ? [{ of: "favorites", items: top }]
    : [];
  for (const meta of rest) {
    const of = dayOf(timeOf(meta, by), now);
    const last = groups[groups.length - 1];
    if (last?.of === of) {
      last.items.push(meta);
    } else {
      groups.push({ of, items: [meta] });
    }
  }
  return groups;
};
