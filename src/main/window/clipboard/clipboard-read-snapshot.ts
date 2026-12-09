import { clipboard, nativeImage } from 'electron'
import { assertClipboardImageByteLengthWithinLimit } from '../../../shared/clipboard/clipboard-image'

type ClipboardItemReader = {
  types: readonly string[]
  getType: (type: string) => Promise<Blob>
}

/** Adapt Electron 44's asynchronous clipboard to the existing paste decoders. */
export async function readClipboardSnapshot() {
  if (typeof clipboard.readBuffer === 'function') {
    return clipboard
  }
  const modernClipboard = clipboard as unknown as { read: () => Promise<ClipboardItemReader[]> }
  const items = await modernClipboard.read()
  const data = new Map<string, Buffer>()
  for (const item of items) {
    for (const type of item.types) {
      if (type === 'electron application/bookmark') {
        continue
      }
      const blob = await item.getType(type)
      if (type.startsWith('image/')) {
        assertClipboardImageByteLengthWithinLimit(blob.size)
      }
      const buffer = Buffer.from(await blob.arrayBuffer())
      data.set(type, buffer)
      const raw = /^electron application\/osclipboard;format="(.*)"$/.exec(type)
      if (raw) {
        data.set(raw[1], buffer)
      }
    }
  }
  return {
    availableFormats: () => [...data.keys()],
    readBuffer: (format: string) => data.get(format) ?? Buffer.alloc(0),
    has: (format: string) => data.has(format),
    readText: () => data.get('text/plain')?.toString('utf8') ?? '',
    readImage: () => {
      const image = [...data].find(([type]) => type.startsWith('image/'))?.[1]
      return image ? nativeImage.createFromBuffer(image) : nativeImage.createEmpty()
    }
  }
}
