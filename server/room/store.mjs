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
  const inTurn = (work) => {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  };
  const write = (name, body, { ifMatch, ifNoneMatch }) =>
    inTurn(async () => {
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

  /** Notes that something was opened: it is as new as today. */
  const touch = (name) => {
    const now = new Date();
    return fs.utimes(path.join(dir, name), now, now).catch(missing);
  };

  /** Deletes the rooms nobody has opened since `before`, in ms. */
  const expire = (before, isOpen) =>
    inTurn(async () => {
      const list = async (name) =>
        (await fs.readdir(path.join(dir, name)).catch(missing)) ?? [];
      const rooms = new Set([
        ...(await list("scenes")),
        ...(await list("files/rooms")),
      ]);
      let count = 0;
      for (const room of rooms) {
        const names = [
          `scenes/${room}`,
          ...(await list(`files/rooms/${room}`)).map(
            (file) => `files/rooms/${room}/${file}`,
          ),
        ];
        const stats = await Promise.all(
          names.map((name) => fs.stat(path.join(dir, name)).catch(missing)),
        );
        if (
          isOpen(room) ||
          stats.some((stat) => stat && stat.mtimeMs >= before)
        ) {
          continue;
        }
        await fs.rm(path.join(dir, names[0]), { force: true });
        await fs.rm(path.join(dir, "files/rooms", room), {
          recursive: true,
          force: true,
        });
        used -= stats.reduce((sum, stat) => sum + (stat?.size ?? 0), 0);
        count++;
      }
      for (const agent of await list("agents")) {
        const file = path.join(dir, "agents", agent);
        const stat = await fs.stat(file).catch(missing);
        if (stat && stat.mtimeMs < before) {
          await fs.rm(file, { force: true });
          used -= stat.size;
        }
      }
      return count;
    });

  return { read, write, touch, expire };
};
