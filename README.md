# YouTube video download API

Send a YouTube link, get the file. A hosted REST API that answers with an MP4 up to the best quality the video has, or its sound
as MP3 or M4A. Nothing to install or keep running, no cookies, no proxies, no Google API key. It works the same from your laptop
and from a cloud server, where YouTube turns most downloaders away with "Sign in to confirm you're not a bot".

```bash
curl https://suprsonic.ai/v1/video/download \
  -H "Authorization: Bearer $SUPRSONIC_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"url": "https://www.youtube.com/watch?v=jNQXAC9IVRw", "quality": "1080", "format": "mp4"}'
```

```json
{
  "success": true,
  "data": {
    "status": "done",
    "download_url": "https://...",
    "expires_at": "2026-12-25T11:04:31+00:00",
    "filename": "Me_at_the_zoo.mp4",
    "filesize_mb": 0.6,
    "duration_seconds": 19,
    "quality": "240p",
    "format": "mp4",
    "title": "Me at the zoo",
    "job_id": "vdl_3f9c2a71b04e8d5c6a1f0e92"
  },
  "error": null,
  "credits_used": 3
}
```

[Get a key](https://suprsonic.ai/get-api-key?utm_source=youtube-video-download-api&utm_medium=readme): 25 free credits once your
email is confirmed, enough for 8 videos, and no card. Or
[see a video arrive first](https://suprsonic.ai/apis/video-download?utm_source=youtube-video-download-api&utm_medium=readme),
without an account.

## Short requests for queue workers

With `background: true`, your worker gets the current state in one request. It can exit while the download runs.
These commands use [Node.js](examples/download.mjs) and the same API key. Use a fresh start key for each new request.
Keep it for retries if you lose the first response.

```bash
node examples/download.mjs --start "https://www.youtube.com/watch?v=jNQXAC9IVRw" order-42 m4a
# If processing, pass data.job_id to your next run after data.retry_after_seconds.
node examples/download.mjs --check "$JOB_ID"
```

Each command prints JSON. Repeat the check while `data.status` is `processing`. On `done`, download
`data.download_url` before `data.expires_at`. Checking the same job again within 24 hours of completion gives you
a working link at no extra charge. A whole MP4 costs 3 credits, M4A or MP3 costs 2, and waiting costs nothing.
For clips, use a regular request or a webhook.

## Examples

Each is one file that uses only what the language brings, waits for long videos and saves the file. Every one of them runs
[every day](https://github.com/founden-bot/youtube-video-download-api/actions/workflows/daily.yml) against the live API.

| | |
|---|---|
| curl | [`examples/download.sh`](examples/download.sh) |
| Python | [`examples/download.py`](examples/download.py) |
| Node.js | [`examples/download.mjs`](examples/download.mjs) |
| PHP | [`examples/download.php`](examples/download.php) |
| Go | [`examples/download.go`](examples/download.go) |
| C# | [`examples/Download.cs`](examples/Download.cs) |
| Java | [`examples/Download.java`](examples/Download.java) |
| Ruby | [`examples/download.rb`](examples/download.rb) |

```bash
export SUPRSONIC_API_KEY=omk_...
python examples/download.py "https://www.youtube.com/watch?v=jNQXAC9IVRw" --quality 1080
```

And four for what comes next: [a whole playlist or channel](examples/playlist.py), [one part of a video](examples/clip.py),
[a webhook that receives the file](examples/webhook.py) and [a file straight into your S3 bucket](examples/to_s3.py).

For Postman, Insomnia or Bruno import [`postman_collection.json`](postman_collection.json). To generate a client, or to give the API to
an AI agent as a tool, use [`openapi.json`](openapi.json).

## How fast it is

<!-- times -->
Measured on 2026-12-31:

| Asked for | Link ready after | What arrived |
|---|---|---|
| A 19-second video, best quality it has | 11 s | 0.6 MB, 320x240 h264, 19 s |
| A Short | 22 s | 25.0 MB, 1080x1920 h264, 64 s |
| 10 minutes, 1080p | 31 s | 293.1 MB, 1920x1080 h264, 10.6 minutes |
| 15 seconds from the middle of it | 30 s | 10.4 MB, 1920x1080 h264, 15 s |
| 14 minutes, sound only (MP3) | 51 s | 20.3 MB, mp3, 14.1 minutes |
| A 53-minute lecture, 720p | 25 s | 211.0 MB, 1280x720 h264, 45.6 minutes |
<!-- /times -->

Every row is a real request on a paid key from one of GitHub's machines, repeated each morning. A day on which one does not come
stays in [`daily/history.csv`](daily/history.csv) like any other.

## The request

`POST https://suprsonic.ai/v1/video/download`

| Field | |
|---|---|
| `url` | The video, a Short or the recording of a live stream. |
| `quality` | `360`, `480`, `720` (default), `1080` or `best`. You get the best the video has up to that. |
| `format` | `mp4` (default), `mp3` or `m4a`. |
| `start_seconds`, `end_seconds` | Only this part, up to 180 seconds, cut on the exact picture. |
| `webhook_url` | An https address of yours. The call answers at once, and the file's link is sent there when it is ready. |
| `upload_url` | An address you signed in your own storage (S3, R2, Google Cloud Storage, Azure). The file is put there: see below. |
| `background` | Set to `true` for a short request. Check again with `{"job_id":"YOUR_JOB_ID","background":true}`. |
| `job_id` | In place of `url`: collects a download that was still in progress. |

**Long videos.** Most videos are in the first answer. When one takes longer than about a minute and a half, the answer says
`"status": "processing"` with a `job_id` and `retry_after_seconds`. Send `{"job_id": "..."}` after that many seconds until it says `done`. Asking is
free. A video of an hour takes 1 to 15 minutes.

**The file.** `download_url` is good for one hour, and the same request within that hour gives the file again at no charge. An MP4 holds H.264 video
and AAC sound whenever YouTube has the chosen quality in H.264, so it plays everywhere. Up to 12 hours and 2 GB.

**Straight into your own storage.** Send a presigned PUT address as `upload_url` and the file goes into your S3, R2, Google Cloud
Storage or Azure bucket without passing through your server. The answer comes at once, and `data.upload.state` for its `job_id`
says `delivered` once it is there. [`examples/to_s3.py`](examples/to_s3.py) does one video, and
[youtube-to-s3](https://github.com/founden-bot/youtube-to-s3) a whole list.

**No file.** The answer says why, costs nothing, and names a fixed `error.code` for your program:

```json
{
  "success": false,
  "error": {
    "code": "video_not_found",
    "message": "YouTube has no video at this link: it was deleted or made private, or the link is wrong.",
    "is_retriable": false
  },
  "credits_used": 0
}
```

`video_not_found`, `video_private`, `age_restricted`, `members_only`, `paid_video`, `region_blocked` and `drm_protected` will not come
later either. `not_ready` is a live stream that has not ended. `site_refused` and `download_failed` are worth another try. All of
them are in [`openapi.json`](openapi.json).

**Webhooks.** Signed as [Standard Webhooks](https://www.standardwebhooks.com) describes, and sent again for about 19 hours when your server does not
answer. [`examples/webhook.py`](examples/webhook.py) checks the signature and saves the file.

## Playlists and channels

`POST https://suprsonic.ai/v1/video/info` with `{"url": "<playlist or channel>", "max_videos": 200}` lists the videos, each with its
link, title, length and date, for 1 credit. Then ask for the files you want. [`examples/playlist.py`](examples/playlist.py) does both and
continues where it stopped. The same call on one video gives its details and formats, and with `"captions": "en"` its transcript.

## What it costs

| | |
|---|---|
| A video | 3 credits, whatever its length and quality |
| Its sound only | 2 credits |
| Up to 50 parts of one video in a day | 3 credits together |
| The details of a video, or the list of a playlist or channel | 1 credit |
| No file, or asking whether it is ready | nothing |

The [$9 Starter Pack](https://suprsonic.ai/get-api-key?buy_pack=starter_500&sent_by=youtube_video_download_api&utm_source=youtube-video-download-api&utm_medium=readme) buys 500 credits once. That covers 166 full videos or 250 audio files.
Use an API key for long videos so you can check when the file is ready.

For a short video without an account, [check the price per call](https://suprsonic.ai/pay-per-call?utm_source=youtube-video-download-api&utm_medium=readme)
or send an unsigned POST to `/api/pay/video-download`. The HTTP 402 response gives you a quote without charging you.
An x402 client can then pay on delivery. Stripe MPP takes payment up front.

## Questions

**Can the official YouTube Data API download videos?** No. It gives titles, statistics, playlists and comments, and has no method that returns a
video file.

**What does this do that yt-dlp or ytdl-core does not?** From your own computer, little: [yt-dlp](https://github.com/yt-dlp/yt-dlp) is free and
excellent. On a server YouTube refuses the address itself, and then you look after proxies, cookies and updates. This API does
that part. Which free libraries still work today, on a server and at home, is in our daily
[YouTube library status](https://github.com/founden-bot/youtube-library-status).

**I already have code on yt-dlp, ytdl-core, youtubei.js or pytube.** Keep it. [yt-dlp-suprsonic](https://github.com/founden-bot/yt-dlp-suprsonic)
and [its siblings](https://suprsonic.ai/integrations?utm_source=youtube-video-download-api&utm_medium=readme) take the videos YouTube refuses through this API, and leave the rest free.

**Can I host it myself?** [video-download-api](https://github.com/founden-bot/video-download-api) is an open-source server on yt-dlp, with this API as
its fallback.

**Only YouTube?** The same call takes TikTok, Instagram, Facebook, X, Vimeo and [more than 1,000 other sites](https://suprsonic.ai/apis/video-download?utm_source=youtube-video-download-api&utm_medium=readme).

**May I download any video?** Download what you have the right to: your own videos, those under a free licence, or those whose owner agreed. YouTube's
terms apply to you. Private, members-only, paid and copy-protected videos are not delivered.

Made by [Suprsonic](https://suprsonic.ai/?utm_source=youtube-video-download-api&utm_medium=readme), not affiliated with YouTube or Google. Questions: support@suprsonic.ai or the
[issues](https://github.com/founden-bot/youtube-video-download-api/issues). The examples are under the MIT license.

## Live Browser Tools, Agent Skills & Hugging Face Spaces

Try Suprsonic capabilities directly in your browser (25 free credits on signup, no card; failed calls on your API key use no credits):

- **Video & Audio:** [TikTok Downloader](https://suprsonic.ai/tiktok-video-downloader), [Facebook Downloader](https://suprsonic.ai/facebook-video-downloader), [Video Clipper](https://suprsonic.ai/video-clipper), [SRT/VTT Subtitle Generator](https://suprsonic.ai/subtitle-generator), [Video to Frames](https://suprsonic.ai/video-to-frames), [Audio Transcriber](https://suprsonic.ai/audio-transcriber), [Ad Breakdown](https://suprsonic.ai/ad-breakdown)
- **Web Data & Enrichment:** [Email Verifier](https://suprsonic.ai/email-verifier), [Work Email Finder](https://suprsonic.ai/email-finder), [Phone Validator](https://suprsonic.ai/phone-validator), [Google Maps Scraper](https://suprsonic.ai/google-maps-scraper), [Company Enrichment](https://suprsonic.ai/company-enrichment), [Website Screenshot](https://suprsonic.ai/website-screenshot)
- **Document AI & Media:** [Invoice OCR Parser](https://suprsonic.ai/invoice-parser), [Background Remover](https://suprsonic.ai/background-remover), [File Converter](https://suprsonic.ai/file-converter), [JSON Extractor](https://suprsonic.ai/json-extractor)
- **Ecosystem:** [14 Agent Skills](https://github.com/founden-bot/suprsonic-skills) | [20 Live Hugging Face Spaces](https://huggingface.co/suprsonic) | [n8n Verified Node & 9 Blueprints](https://github.com/founden-bot/n8n-suprsonic-workflows)

## Try Live (Zero Login), Hosted MCP & Pricing

- **Preview your own video before signing up.** [Paste a YouTube link](https://suprsonic.ai/apis/video-download?utm_source=github&utm_medium=youtube-video-download-api)
- **Hosted Streamable HTTP MCP (all 29 tools):** `https://suprsonic.ai/v1/mcp` or focused servers `/v1/mcp/web`, `/v1/mcp/enrich`, `/v1/mcp/voice`, `/v1/mcp/video`
- **9-Framework AI Agent Starter Cookbook:** [github.com/founden-bot/suprsonic-mcp-cookbook](https://github.com/founden-bot/suprsonic-mcp-cookbook)
- **API key pricing** 25 free credits on email confirmation (no card) at [suprsonic.ai/get-api-key](https://suprsonic.ai/get-api-key?utm_source=github&utm_medium=youtube-video-download-api), prepaid packs (valid for 12 months) from [$9 Starter Pack (500 credits)](https://suprsonic.ai/get-api-key?buy_pack=starter_500&utm_source=github&utm_medium=youtube-video-download-api), Pro $29/mo (7-day / 300-credit free trial) at [suprsonic.ai/plans](https://suprsonic.ai/plans), or [$290 Pro Annual Pass (24,000 credits)](https://suprsonic.ai/get-api-key?buy_pack=annual_pro_290&utm_source=github&utm_medium=youtube-video-download-api).
