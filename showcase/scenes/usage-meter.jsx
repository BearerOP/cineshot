// Usage Meter: a disk as a bar of live dither. Rescan drains, sweeps and refills it; an item's action
// dissolves its pixels. It floats on the ground as its own card, in the site's colours.
import React from "react"
import { STORAGE_SAMPLE, UsageMeter } from "@/components/craft/usage-meter"
import { meterStyle } from "@/components/craft-page/usage-meter-demo"

// The meter draws on a canvas at the screen's pixel ratio (2 at most). The camera comes far closer
// than a screen does, so the stage says 2: with the nearest-pixel scaling in the scene's CSS, every
// dither cell stays a hard square at any magnification.
Object.defineProperty(window, "devicePixelRatio", { get: () => 2, configurable: true })

// The meter's loose pixels and flickering paths ask for chance: the same chance on every run.
let seed = 20261227
Math.random = () => {
  seed |= 0
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

// What a second reading finds: every figure a little off the first, as a real disk would be.
const FRESH = { apps: 54.2, developer: 41.8, photos: 58.9, movies: 44.1, documents: 43.0, music: 12.1, system: 36.7, caches: 46.3, trash: 33.5 }
const measure = () =>
  new Promise((resolve) => window.setTimeout(() => resolve(STORAGE_SAMPLE.map((item) => ({ ...item, value: FRESH[item.id] ?? item.value }))), 2600))

const style = { ...meterStyle, "--um-radius": "16px" }

export default function Scene() {
  return (
    <div className="set um-set">
      <UsageMeter items={STORAGE_SAMPLE} capacity={512} onRescan={measure} style={style} />
    </div>
  )
}
