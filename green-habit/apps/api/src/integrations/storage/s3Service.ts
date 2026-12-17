import crypto from 'crypto';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';
import { AppError } from '../../common/errors/AppError';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const s3Client = new S3Client({
  region: env.S3_REGION,
  endpoint: env.S3_ENDPOINT,
  forcePathStyle: true,
  credentials: {
    accessKeyId: env.S3_ACCESS_KEY,
    secretAccessKey: env.S3_SECRET_KEY,
  },
});

export class StorageService {
  async createPresignedUpload(userId: string, folder: string, mimeType: string, sizeBytes: number) {
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new AppError(400, 'INVALID_FILE_TYPE', 'Only JPEG, PNG, WEBP, and PDF files are allowed');
    }
    if (sizeBytes > 10 * 1024 * 1024) {
      throw new AppError(400, 'FILE_TOO_LARGE', 'Maximum file size is 10 MB');
    }

    const ext = mimeType.split('/')[1] === 'jpeg' ? 'jpg' : mimeType.split('/')[1];
    const storageKey = `${folder}/${userId}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}.${ext}`;

    const command = new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: storageKey,
      ContentType: mimeType,
    });

    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    return { storageKey, uploadUrl, expiresInSeconds: 300 };
  }

  async createPresignedDownload(storageKey: string) {
    const command = new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: storageKey });
    const downloadUrl = await getSignedUrl(s3Client, command, { expiresIn: 600 });
    return { downloadUrl, expiresInSeconds: 600 };
  }
}
