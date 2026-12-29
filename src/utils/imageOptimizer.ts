import type { ImagePickerResult, ImagePickerAsset } from 'expo-image-picker';

/**
 * Shrinks picked/captured photos before upload so they finish on 2G/3G or a weak signal.
 *
 * Phone cameras produce 12–200 MP photos (3–10 MB each even at quality 0.8). Downscaling the longest side to
 * MAX_DIMENSION and re-encoding as JPEG brings a photo to roughly 200–500 KB, with no visible loss on a phone
 * or the web CRM.
 *
 * Safe by design:
 *  - videos and images already small enough are passed through untouched
 *  - if the native module is missing (an OTA update running on an older store build that doesn't include
 *    expo-image-manipulator) or anything fails, the original asset is returned — uploads never break
 *  - don't use for logos: transparent PNGs would lose their transparency as JPEG
 */
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.7;

type ManipulatorModule = typeof import('expo-image-manipulator');
let manipulatorModule: ManipulatorModule | null | undefined;

function getManipulator(): ManipulatorModule | null {
  if (manipulatorModule !== undefined) return manipulatorModule;
  try {
    // Lazy + guarded: requiring a native module that isn't in the binary throws at load time
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    manipulatorModule = require('expo-image-manipulator') as ManipulatorModule;
  } catch {
    manipulatorModule = null;
  }
  return manipulatorModule;
}

function toJpegName(name: string | null | undefined): string | null | undefined {
  if (!name) return name;
  return /\.[a-z0-9]+$/i.test(name) ? name.replace(/\.[a-z0-9]+$/i, '.jpg') : `${name}.jpg`;
}

export async function optimizeImageAsset(asset: ImagePickerAsset): Promise<ImagePickerAsset> {
  if (asset.type === 'video' || asset.type === 'livePhoto' || asset.type === 'pairedVideo') return asset;
  const { width, height } = asset;
  if (!width || !height || Math.max(width, height) <= MAX_DIMENSION) return asset;

  const mod = getManipulator();
  if (!mod) return asset;

  try {
    const context = mod.ImageManipulator.manipulate(asset.uri);
    // Only the longest side is given — the other is scaled to keep the aspect ratio
    context.resize(width >= height ? { width: MAX_DIMENSION, height: null } : { width: null, height: MAX_DIMENSION });
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({
      compress: JPEG_QUALITY,
      format: mod.SaveFormat.JPEG,
      base64: !!asset.base64, // keep base64 in sync for screens that send it inline
    });

    return {
      ...asset,
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
      mimeType: 'image/jpeg',
      fileName: toJpegName(asset.fileName),
      fileSize: undefined, // unknown after re-encoding
      base64: asset.base64 ? saved.base64 ?? asset.base64 : asset.base64,
      exif: undefined, // drop EXIF (can hold GPS location) — it no longer matches the resized image anyway
    };
  } catch (err) {
    if (__DEV__) console.warn('[imageOptimizer] Resize failed, uploading original:', err);
    return asset;
  }
}

/** Drop-in wrapper: `const result = await optimizePickerResult(await ImagePicker.launchCameraAsync(...))` */
export async function optimizePickerResult<T extends ImagePickerResult>(result: T): Promise<T> {
  if (result.canceled || !result.assets?.length) return result;
  const assets = await Promise.all(result.assets.map(optimizeImageAsset));
  return { ...result, assets } as T;
}
