// Comet Text: a reply streaming in behind a comet. The site's demo (a mono paragraph and its speed
// slider), given a question to answer and a reply that arrives in two chunks, as a model's does.
// The film starts the stream and sends the second chunk: window.__comet.play() and .more().
import React, { useEffect, useState } from "react"
import { CometText } from "@/components/craft/comet-text"
import { Label, Slider } from "@/components/ds"

const FIRST =
  "Streaming is a small lie told well. The whole answer does not exist yet, so the interface shows the part that does, and lets the edge of it glow like a comet until the words have landed."
const REST =
  "\n\nNothing on the page moves while it happens. Every line is already where it will end up, so a sentence never jumps as it grows, and the eye can keep reading just behind the light instead of chasing the text."

export default function Scene() {
  const [speed, setSpeed] = useState(30)
  const [playing, setPlaying] = useState(false)
  const [text, setText] = useState(FIRST)

  useEffect(() => {
    window.__comet = { play: () => setPlaying(true), more: () => setText(FIRST + REST) }
  }, [])

  return (
    <div className="set ct-set">
      <div className="ct">
        <div className="ct-top">
          <Label>Reply</Label>
          <Label>Comet Text</Label>
        </div>
        <p className="ct-ask">Why does a streamed answer feel faster than one that appears all at once?</p>
        <p className="ct-reply font-mono text-base leading-relaxed">
          <CometText text={text} speed={speed} autoPlay={playing} />
        </p>
        <div className="ct-speed flex items-center gap-4">
          <Label>Speed</Label>
          <Slider aria-label="Characters per second" value={speed} min={20} max={240} step={10} onChange={setSpeed} />
          <Label tone="default">{speed}/s</Label>
        </div>
      </div>
    </div>
  )
}
