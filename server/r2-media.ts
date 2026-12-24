import crypto from "node:crypto";

/**
 * Cloudflare R2 object storage client (S3-compatible, SigV4).
 *
 * Safety defaults:
 * - MEDIA_STORAGE_MODE defaults to "turso": no R2 write is attempted.
 * - MEDIA_DELIVERY_MODE defaults to "turso": public media URLs keep
 *   serving retained database bytes until an explicit cutover.
 * - Credentials are read only from server environment variables and are
 *   never included in errors or logs.
 */

export type MediaStorageMode = "turso" | "dual" | "r2";
export type MediaDeliveryMode = "turso" | "r2";

export interface R2MediaConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
  endpoint: string;
}

export interface R2PutInput {
  kind: string;
  ownerKey: string;
  mimeType: string;
  bytes: Buffer;
  sha256: string;
}

export interface R2StoredObject {
  objectKey: string;
  publicUrl: string;
  byteSize: number;
  mimeType: string;
  sha256: string;
}

export interface R2MediaClient {
  putObject(input: R2PutInput): Promise<R2StoredObject>;
  putRawObject(input: {
    objectKey: string;
    bytes: Buffer;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ objectKey: string; byteSize: number; sha256: string }>;
  headObject(objectKey: string): Promise<{
    byteSize: number;
    mimeType: string;
    sha256: string | null;
  } | null>;
}

type EnvLike = Record<string, string | undefined>;
type FetchLike = typeof fetch;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

export function mediaStorageMode(env: EnvLike = process.env): MediaStorageMode {
  const raw = String(env.MEDIA_STORAGE_MODE || "turso").trim().toLowerCase();
  return raw === "dual" || raw === "r2" ? raw : "turso";
}

export function mediaDeliveryMode(env: EnvLike = process.env): MediaDeliveryMode {
  return String(env.MEDIA_DELIVERY_MODE || "turso").trim().toLowerCase() === "r2"
    ? "r2"
    : "turso";
}

export function r2ConfigFromEnv(env: EnvLike = process.env): R2MediaConfig | null {
  const accountId = String(env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = String(env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = String(env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = String(env.R2_BUCKET || "recruitmentalert-media").trim();
  const publicBaseUrl = String(
    env.R2_PUBLIC_BASE_URL || "https://media.recruitmentalert.com.ng",
  )
    .trim()
    .replace(/\/+$/, "");

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null;
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(bucket)) return null;

  let parsed: URL;
  try {
    parsed = new URL(publicBaseUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucket,
    publicBaseUrl,
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  };
}

export function buildR2ObjectKey(input: {
  kind: string;
  ownerKey: string;
  mimeType: string;
  sha256: string;
}): string {
  const ext = EXT_BY_MIME[input.mimeType.toLowerCase()] || "bin";
  const safeKind = encodeURIComponent(input.kind);
  const safeOwner = encodeURIComponent(input.ownerKey);
  const safeSha = input.sha256.toLowerCase().replace(/[^a-f0-9]/g, "");
  if (safeSha.length !== 64) throw new Error("R2 object key requires a SHA-256 hex digest.");
  return `${safeKind}/${safeOwner}/${safeSha}.${ext}`;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function encodePath(path: string): string {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

export class R2MediaHttpClient implements R2MediaClient {
  private readonly config: R2MediaConfig;
  private readonly fetchImpl: FetchLike;
  private readonly now: () => Date;

  constructor(
    config: R2MediaConfig,
    options?: { fetchImpl?: FetchLike; now?: () => Date },
  ) {
    this.config = config;
    this.fetchImpl = options?.fetchImpl || fetch;
    this.now = options?.now || (() => new Date());
  }

  private signedRequest(input: {
    method: "PUT" | "HEAD";
    objectKey: string;
    body?: Buffer;
    headers?: Record<string, string>;
  }): { url: string; headers: Record<string, string> } {
    const url = new URL(
      `${this.config.endpoint}/${this.config.bucket}/${encodePath(input.objectKey)}`,
    );
    const body = input.body || Buffer.alloc(0);
    const payloadHash = sha256Hex(body);
    const date = this.now();
    const amzDate = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);

    const headers: Record<string, string> = {
      host: url.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      ...(input.headers || {}),
    };
    const signedHeaderNames = Object.keys(headers)
      .map((name) => name.toLowerCase())
      .sort();
    const canonicalHeaders = signedHeaderNames
      .map((name) => `${name}:${String(headers[name] || headers[Object.keys(headers).find((k) => k.toLowerCase() === name) || name]).trim()}\n`)
      .join("");
    const canonicalRequest = [
      input.method,
      url.pathname,
      "",
      canonicalHeaders,
      signedHeaderNames.join(";"),
      payloadHash,
    ].join("\n");
    const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");
    const kDate = hmac(`AWS4${this.config.secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, "auto");
    const kService = hmac(kRegion, "s3");
    const kSigning = hmac(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign)
      .digest("hex");

    return {
      url: url.toString(),
      headers: {
        ...headers,
        Authorization:
          `AWS4-HMAC-SHA256 Credential=${this.config.accessKeyId}/${credentialScope}, ` +
          `SignedHeaders=${signedHeaderNames.join(";")}, Signature=${signature}`,
      },
    };
  }

  private async request(input: {
    method: "PUT" | "HEAD";
    objectKey: string;
    body?: Buffer;
    headers?: Record<string, string>;
  }): Promise<Response> {
    const signed = this.signedRequest(input);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      return await this.fetchImpl(signed.url, {
        method: input.method,
        headers: signed.headers,
        body: input.method === "PUT" && input.body ? new Uint8Array(input.body) : undefined,
        signal: controller.signal,
      });
    } catch {
      throw new Error(`R2 ${input.method} request failed before a response was received.`);
    } finally {
      clearTimeout(timeout);
    }
  }

  public async putObject(input: R2PutInput): Promise<R2StoredObject> {
    const actualSha = sha256Hex(input.bytes);
    if (actualSha !== input.sha256.toLowerCase()) {
      throw new Error("R2 upload refused: byte SHA-256 does not match metadata.");
    }
    const objectKey = buildR2ObjectKey(input);
    const response = await this.request({
      method: "PUT",
      objectKey,
      body: input.bytes,
      headers: {
        "cache-control": "public, max-age=31536000, immutable",
        "content-type": input.mimeType,
        "x-amz-meta-sha256": actualSha,
      },
    });
    if (!response.ok) {
      throw new Error(`R2 PUT failed with HTTP ${response.status}.`);
    }

    const head = await this.headObject(objectKey);
    if (!head) throw new Error("R2 PUT verification failed: object not found after upload.");
    if (head.byteSize !== input.bytes.length) {
      throw new Error(
        `R2 PUT verification failed: object size mismatch (expected ${input.bytes.length}, HEAD reported ${head.byteSize}).`,
      );
    }
    if (head.mimeType.toLowerCase() !== input.mimeType.toLowerCase()) {
      throw new Error("R2 PUT verification failed: object content type mismatch.");
    }
    if (head.sha256 && head.sha256.toLowerCase() !== actualSha) {
      throw new Error("R2 PUT verification failed: object SHA-256 metadata mismatch.");
    }

    return {
      objectKey,
      publicUrl: `${this.config.publicBaseUrl}/${encodePath(objectKey)}`,
      byteSize: input.bytes.length,
      mimeType: input.mimeType,
      sha256: actualSha,
    };
  }

  /**
   * Upload an arbitrary object (private backups). Defaults to no-store
   * cache; caller chooses the bucket through config, so a private bucket
   * config keeps the object private. HEAD-verifies size and SHA metadata.
   */
  public async putRawObject(input: {
    objectKey: string;
    bytes: Buffer;
    contentType: string;
    cacheControl?: string;
  }): Promise<{ objectKey: string; byteSize: number; sha256: string }> {
    const sha256 = sha256Hex(input.bytes);
    const response = await this.request({
      method: "PUT",
      objectKey: input.objectKey,
      body: input.bytes,
      headers: {
        "cache-control": input.cacheControl || "private, no-store",
        "content-type": input.contentType,
        "x-amz-meta-sha256": sha256,
      },
    });
    if (!response.ok) {
      throw new Error(`R2 PUT failed with HTTP ${response.status}.`);
    }
    const head = await this.headObject(input.objectKey);
    if (!head) throw new Error("R2 PUT verification failed: object not found after upload.");
    if (head.byteSize !== input.bytes.length) {
      throw new Error(
        `R2 PUT verification failed: object size mismatch (expected ${input.bytes.length}, HEAD reported ${head.byteSize}).`,
      );
    }
    if (head.sha256 && head.sha256.toLowerCase() !== sha256) {
      throw new Error("R2 PUT verification failed: object SHA-256 metadata mismatch.");
    }
    return { objectKey: input.objectKey, byteSize: input.bytes.length, sha256 };
  }

  public async headObject(objectKey: string): Promise<{
    byteSize: number;
    mimeType: string;
    sha256: string | null;
  } | null> {
    // Identity encoding: text objects (SVG) can be gzip-compressed in
    // transit, which makes HEAD content-length the compressed size and
    // fails verification against the stored byte length.
    const response = await this.request({
      method: "HEAD",
      objectKey,
      headers: { "accept-encoding": "identity" },
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`R2 HEAD failed with HTTP ${response.status}.`);
    return {
      byteSize: Number(response.headers.get("content-length") || 0),
      mimeType: response.headers.get("content-type") || "",
      sha256: response.headers.get("x-amz-meta-sha256"),
    };
  }
}

export function r2ClientFromEnv(env: EnvLike = process.env): R2MediaClient | null {
  const config = r2ConfigFromEnv(env);
  return config ? new R2MediaHttpClient(config) : null;
}
