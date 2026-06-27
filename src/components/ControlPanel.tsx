import { useStampStore } from '@/state/useStampStore'
import { downloadStl } from '@/lib/stl'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Button } from '@/components/ui/button'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'
import { UploadZone } from './UploadZone'
import type { ReliefMode, BaseShape } from '@/lib/params'

function NumberSlider({
  label, value, min, max, step, onChange, suffix = 'mm',
}: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-sm">
        <Label>{label}</Label>
        <span className="text-muted-foreground">{value}{suffix}</span>
      </div>
      <Slider min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} />
    </div>
  )
}

export function ControlPanel() {
  const params = useStampStore((s) => s.params)
  const setParam = useStampStore((s) => s.setParam)
  const geometry = useStampStore((s) => s.geometry)
  const footprint = useStampStore((s) => s.footprint)

  return (
    <div className="w-80 shrink-0 h-full overflow-y-auto border-r p-4 space-y-5">
      <UploadZone />

      <div className="space-y-2">
        <Label>Relief mode</Label>
        <Select value={params.reliefMode} onValueChange={(v) => setParam('reliefMode', v as ReliefMode)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="raised">Raised</SelectItem>
            <SelectItem value="recessed">Recessed</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <NumberSlider label="Relief depth" value={params.reliefDepth} min={0.5} max={10} step={0.5} onChange={(v) => setParam('reliefDepth', v)} />

      <div className="space-y-2">
        <Label>Base shape</Label>
        <Select value={params.baseShape} onValueChange={(v) => setParam('baseShape', v as BaseShape)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="aspect">Match aspect</SelectItem>
            <SelectItem value="round">Round</SelectItem>
            <SelectItem value="square">Square</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <NumberSlider label="Base margin" value={params.baseMargin} min={0} max={20} step={0.5} onChange={(v) => setParam('baseMargin', v)} />
      <NumberSlider label="Base thickness" value={params.baseThickness} min={1} max={15} step={0.5} onChange={(v) => setParam('baseThickness', v)} />

      <NumberSlider
        label="Handle size" suffix="% of stamp"
        value={Math.round(params.handleDiameterFrac * 100)}
        min={20} max={100} step={5}
        onChange={(v) => setParam('handleDiameterFrac', v / 100)}
      />
      <NumberSlider
        label="Min stamp height" value={params.minStampHeight}
        min={10} max={80} step={1}
        onChange={(v) => setParam('minStampHeight', v)}
      />

      <div className="flex items-center justify-between">
        <Label>Mirror (for correct impression)</Label>
        <Switch checked={params.mirror} onCheckedChange={(v) => setParam('mirror', v)} />
      </div>

      <div className="space-y-1">
        <Label>Footprint width (mm)</Label>
        <input
          type="number"
          min={0}
          step={1}
          disabled={!footprint}
          value={footprint ? Math.round(footprint.width * 100) / 100 : ''}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (!footprint || !(v > 0)) return
            setParam('scale', params.scale * (v / footprint.width))
            setParam('footprintWidth', v)
          }}
          className="w-full rounded border bg-background px-2 py-1 text-sm"
        />
      </div>
      <NumberSlider label="Scale" value={params.scale} min={0.1} max={5} step={0.1} suffix="×" onChange={(v) => setParam('scale', v)} />
      <NumberSlider label="Curve quality" value={params.curveSegments} min={2} max={48} step={1} suffix=" seg" onChange={(v) => setParam('curveSegments', v)} />

      <Button
        className="w-full" disabled={!geometry}
        onClick={() => geometry && downloadStl(geometry, 'stamp.stl')}
      >
        Export STL
      </Button>
    </div>
  )
}
