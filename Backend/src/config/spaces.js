// config/spaces.js
import { S3Client } from "@aws-sdk/client-s3";
import env from "./env.js";

export const s3Client = new S3Client({
  region: env.DO_SPACES_REGION,
  endpoint: env.DO_SPACES_ENDPOINT,
  credentials:
    env.DO_SPACES_KEY && env.DO_SPACES_SECRET
      ? {
          accessKeyId: env.DO_SPACES_KEY,
          secretAccessKey: env.DO_SPACES_SECRET,
        }
      : undefined,
});
