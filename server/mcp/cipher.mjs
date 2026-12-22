/** The app's encryption and file format (packages/excalidraw/data/encode.ts). */
import { webcrypto } from "node:crypto";
import { deflateSync, inflateSync } from "node:zlib";

const { subtle } = webcrypto;
const IV_BYTES = 12;
/** what a compressed image may unpack to */
const MAX_FILE = 32 * 1024 * 1024;

export const importKey = (key) =>
  subtle.importKey(
    "jwk",
    { alg: "A128GCM", ext: true, k: key, kty: "oct" },
    { name: "AES-GCM", length: 128 },
    false,
    ["encrypt", "decrypt"],
  );

export const encrypt = async (key, data) => {
  const iv = webcrypto.getRandomValues(new Uint8Array(IV_BYTES));
  const encrypted = await subtle.encrypt({ name: "AES-GCM", iv }, key, data);
  return { iv, data: Buffer.from(encrypted) };
};

export const decrypt = async (key, iv, data) =>
  Buffer.from(await subtle.decrypt({ name: "AES-GCM", iv }, key, data));

/** scenes: the initialization vector, then the elements as JSON */
export const packScene = async (key, elements) => {
  const { iv, data } = await encrypt(
    key,
    Buffer.from(JSON.stringify(elements)),
  );
  return Buffer.concat([iv, data]);
};

export const unpackScene = async (key, body) =>
  JSON.parse(
    await decrypt(key, body.subarray(0, IV_BYTES), body.subarray(IV_BYTES)),
  );

const uint32 = (value) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
};

const join = (...chunks) =>
  Buffer.concat([
    uint32(1),
    ...chunks.flatMap((chunk) => [uint32(chunk.length), chunk]),
  ]);

const split = (body) => {
  const chunks = [];
  for (let at = 4; at < body.length; ) {
    const size = body.readUInt32BE(at);
    chunks.push(body.subarray(at + 4, at + 4 + size));
    at += 4 + size;
  }
  return chunks;
};

export const packFile = async (key, dataURL, metadata) => {
  const { iv, data } = await encrypt(
    key,
    deflateSync(
      join(Buffer.from(JSON.stringify(metadata)), Buffer.from(dataURL)),
    ),
  );
  const format = { version: 2, compression: "pako@1", encryption: "AES-GCM" };
  return join(Buffer.from(JSON.stringify(format)), iv, data);
};

export const unpackFile = async (key, body) => {
  const [, iv, data] = split(body);
  const contents = inflateSync(await decrypt(key, iv, data), {
    maxOutputLength: MAX_FILE,
  });
  return String(split(contents)[1]);
};
