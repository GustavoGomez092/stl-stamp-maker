import { useRef, type DragEvent } from 'react'
import { useStampStore } from '@/state/useStampStore'

export function UploadZone() {
  const inputRef = useRef<HTMLInputElement>(null)
  const loadSvgText = useStampStore((s) => s.loadSvgText)
  const rebuild = useStampStore((s) => s.rebuild)
  const error = useStampStore((s) => s.error)

  const handleFile = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.svg')) {
      useStampStore.setState({ error: 'Please upload an .svg file.' })
      return
    }
    const text = await file.text()
    loadSvgText(text)
    rebuild()
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  return (
    <div>
      <div
        onDrop={onDrop}
        onDragOver={(e) => e.preventDefault()}
        onClick={() => inputRef.current?.click()}
        className="border-2 border-dashed rounded-lg p-6 text-center cursor-pointer hover:bg-muted/50"
      >
        <p className="text-sm text-muted-foreground">Drop an SVG here or click to upload</p>
        {/* No `accept` filter: macOS reports SVG UTIs inconsistently, which made
            the native picker grey out valid .svg files. We validate by
            extension in handleFile instead. */}
        <input
          ref={inputRef} type="file" className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
      </div>
      {error && <p className="text-sm text-red-500 mt-2">{error}</p>}
    </div>
  )
}
