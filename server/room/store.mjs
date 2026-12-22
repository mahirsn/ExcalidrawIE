import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const etagOf = (body) =>
  `"${createHash("sha256").update(body).digest("base64url")}"`;

const missing = (error) => {
  if (error.code !== "ENOENT") {
    throw error;
  }
  return null;
};

/** Files in `dir` that together stay under `maxBytes`. */
export const createStore = async (dir, maxBytes) => {
  await fs.mkdir(dir, { recursive: true });
  let used = 0;
  for (const name of await fs.readdir(dir, { recursive: true })) {
    if (name.endsWith(".tmp")) {
      await fs.rm(path.join(dir, name)); // cut off while it was written
      continue;
    }
    const stat = await fs.stat(path.join(dir, name));
    used += stat.isFile() ? stat.size : 0;
  }

  const read = async (name) => {
    const body = await fs.readFile(path.join(dir, name)).catch(missing);
    return body && { body, etag: etagOf(body) };
  };

  // one write at a time, so that nothing changes between check and write
  let queue = Promise.resolve();
  const write = (name, body, { ifMatch, ifNoneMatch }) => {
    const result = queue.then(async () => {
      const previous = await read(name);
      if (
        (ifMatch && previous?.etag !== ifMatch) ||
        (ifNoneMatch === "*" && previous)
      ) {
        return { status: 412 };
      }
      const growth = body.length - (previous?.body.length ?? 0);
      if (growth > 0 && used + growth > maxBytes) {
        return { status: 507 };
      }
      const file = path.join(dir, name);
      const temporary = `${file}.${randomUUID()}.tmp`;
      await fs.mkdir(path.dirname(file), { recursive: true });
      try {
        await fs.writeFile(temporary, body);
        await fs.rename(temporary, file);
      } catch (error) {
        await fs.rm(temporary, { force: true });
        throw error;
      }
      used += growth;
      return { status: 204, etag: etagOf(body) };
    });
    queue = result.catch(() => {});
    return result;
  };

  return { read, write };
};
