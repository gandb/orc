import { clipboard, nativeImage, type NativeImage } from 'electron'
import {
  assertClipboardImageByteLengthWithinLimit,
  assertClipboardImageDimensionsWithinLimit
} from '../../../shared/clipboard/clipboard-image'
import { readRasterImageDimensions } from '../../../shared/file-preview/raster-image-dimensions'

export function readClipboardNativeImage(
  reader: Pick<typeof clipboard, 'readImage' | 'readBuffer'> = clipboard
): NativeImage {
  const image = reader.readImage()
  if (!image.isEmpty() || process.platform !== 'darwin') {
    return image
  }
  // CleanShot can store JPEG bytes as public.png, which readImage decodes as PNG only.
  const buffer = reader.readBuffer('public.png')
  if (buffer.length === 0) {
    return image
  }
  assertClipboardImageByteLengthWithinLimit(buffer.length)
  const dimensions = readRasterImageDimensions(buffer)
  if (dimensions) {
    assertClipboardImageDimensionsWithinLimit(dimensions)
  }
  return nativeImage.createFromBuffer(buffer)
}
