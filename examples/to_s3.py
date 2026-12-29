"""A video straight into your own S3 bucket, without passing through this machine.

    pip install boto3
    python examples/to_s3.py "https://www.youtube.com/watch?v=jNQXAC9IVRw" my-bucket videos/zoo.mp4 eu-west-1
"""
import json, os, sys, time, urllib.request

import boto3
from botocore.config import Config

link, bucket, key, region = sys.argv[1:5]


def call(body):
    request = urllib.request.Request("https://suprsonic.ai/v1/video/download", data=json.dumps(body).encode(), headers={
        "Authorization": f"Bearer {os.environ['SUPRSONIC_API_KEY']}", "Content-Type": "application/json"})
    answer = json.load(urllib.request.urlopen(request, timeout=120))
    if not answer["success"]:
        sys.exit(answer["error"]["message"])
    return answer["data"]


# Signed here, with your own AWS credentials: only this address leaves your machine, and it can write this one file.
s3 = boto3.client("s3", region_name=region, endpoint_url=f"https://s3.{region}.amazonaws.com",
                  config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}))
put = s3.generate_presigned_url("put_object", Params={"Bucket": bucket, "Key": key}, ExpiresIn=12 * 3600)

job = call({"url": link, "quality": "1080", "upload_url": put})["job_id"]
while True:
    upload = call({"job_id": job, "background": True}).get("upload", {})
    if upload.get("state") == "delivered":
        break
    if upload.get("state") == "gave_up":
        sys.exit(upload["last_answer"])
    time.sleep(3)
print(f"s3://{bucket}/{key}")
