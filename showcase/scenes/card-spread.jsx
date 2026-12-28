// Card Spread: a stack of photographs that opens into an arc; a pressed card flies up large.
// The demo on the site asks Next's image optimiser for its copies, which the stage does not have,
// so the same five photographs are given to the real component straight from /public.
import React from "react"
import { CardSpread } from "@/components/craft/card-spread"

const photo = (file, alt) => ({ src: `/images/photography/${file}.jpg`, alt })
const cards = [
  photo("img-7301", "The wing of a plane through its window, over the clouds"),
  photo("img-4929", "A mustard flower in front of a yellow field"),
  photo("img-5550", "A lake at dusk, with a town along the far shore"),
  photo("img-7141", "A cup of coffee with a leaf drawn in its milk"),
  photo("img-9347", "The sun going down over rooftops, under a grey sky"),
]

export default function Scene() {
  return (
    <div className="set">
      <div className="cs-page">
        <header className="cs-head">
          <span className="cs-title">Photographs</span>
          <span className="cs-meta">Roll 14 · 05 frames</span>
        </header>
        <CardSpread cards={cards} label="Photographs" />
        <footer className="cs-foot">
          <span>35 mm</span>
          <span>Portra 400</span>
          <span>Winter 2026</span>
        </footer>
      </div>
    </div>
  )
}
