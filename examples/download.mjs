// Download a YouTube video in Node.js 18 or newer, with nothing to install:
//   node download.mjs "https://www.youtube.com/watch?v=jNQXAC9IVRw" 1080 mp4
import { createWriteStream } from "node:fs";
import { pathToFileURL } from "node:url";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

async function call(body, idempotencyKey) {
  if (!process.env.SUPRSONIC_API_KEY) throw new Error("Set SUPRSONIC_API_KEY first.");
  const headers = { Authorization: `Bearer ${process.env.SUPRSONIC_API_KEY}`, "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await fetch("https://suprsonic.ai/v1/video/download", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const answer = await response.json();
  if (!response.ok || !answer.success) {
    const error = answer.error ?? answer.detail ?? answer;
    throw Object.assign(new Error(error.tell_user ?? error.detail ?? error.message ?? error.title ?? `HTTP ${response.status}`), {
      status: response.status, error, retryAfter: response.headers.get("retry-after"),
    });
  }
  return answer;
}

// One call per worker invocation. Only retries of the initial request reuse the start key.
export function downloadStep({ url, job_id, quality = "720", format = "mp4", startKey }) {
  if (Boolean(url) === Boolean(job_id)) throw new Error("Supply either url or job_id.");
  if (job_id) return call({ job_id, background: true });
  if (!startKey) throw new Error("Supply a stable startKey for this delivery.");
  return call({ url, quality, format, background: true }, startKey);
}

export async function download(url, { quality = "720", format = "mp4" } = {}) {
  let { data } = await call({ url, quality, format });
  while (data.status === "processing") { // a long video: asking again is free
    await new Promise((done) => setTimeout(done, data.retry_after_seconds * 1000));
    ({ data } = await call({ job_id: data.job_id }));
  }
  const file = await fetch(data.download_url);
  if (!file.ok) throw new Error(`The file answered HTTP ${file.status}`);
  await pipeline(Readable.fromWeb(file.body), createWriteStream(data.filename));
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [action, input, option, format] = process.argv.slice(2);
  if (action === "--start" || action === "--check") {
    const request = action === "--start"
      ? { url: input, startKey: option, format }
      : { job_id: input };
    try {
      console.log(JSON.stringify(await downloadStep(request)));
    } catch (reason) {
      console.error(JSON.stringify({ message: reason.message, status: reason.status, error: reason.error, retryAfter: reason.retryAfter }));
      process.exitCode = 1;
    }
  } else if (action) {
    const { filename, quality: arrived, duration_seconds } = await download(action, { quality: input, format: option });
    console.log(`${filename}, ${arrived}, ${duration_seconds} s`);
  }
}
