/**
 * Parts of the editor that are loaded right after it, apart from it, so that
 * it starts no slower for them. Without them it is still an editor.
 */
import { lazy, Suspense } from "react";

import type { ComponentType } from "react";

export const later = <Props extends object>(
  load: () => Promise<ComponentType<Props>>,
) => {
  const Part = lazy(async () => {
    try {
      return { default: await load() };
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(error);
      return { default: (() => null) as ComponentType<Props> };
    }
  }) as unknown as ComponentType<Props>;
  return (props: Props) => (
    <Suspense fallback={null}>
      <Part {...props} />
    </Suspense>
  );
};
