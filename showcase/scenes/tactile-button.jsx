// Tactile Button: a family of the real button, floating. Each one, pressed, loads and then confirms.
// Every state is the component's own: the press (the surface gives, the label stays), the bars, the check.
import React, { useRef, useState } from "react"
import { ArrowUpRight, Link2, Send } from "lucide-react"
import { TactileButton } from "@/components/craft/tactile-button"

// One button with a life: idle, then loading for `wait` ms, then its success face.
function Act({ wait = 1800, done = true, style, ...props }) {
  const [state, setState] = useState("idle")
  const timer = useRef(null)
  const press = () => {
    if (state !== "idle") return
    setState("loading")
    timer.current = setTimeout(() => setState("done"), wait)
  }
  return (
    <span className="tb-at" style={style}>
      <TactileButton {...props} loading={state === "loading"} success={state === "done" && done} onClick={press} />
    </span>
  )
}

export default function Scene() {
  return (
    <div className="set">
      <div className="tb">
        <Act className="tb-invite" size="sm" rounded wait={1300} done="Sent" iconStart={<Send />} style={{ left: 96, top: 34 }}>
          Invite
        </Act>
        <Act className="tb-copy" size="md" wait={1100} done="Copied" iconStart={<Link2 />} style={{ left: 372, top: 58 }}>
          Copy link
        </Act>
        <Act className="tb-save" size="lg" wait={2400} done="Saved" style={{ left: 214, top: 148 }}>
          Save changes
        </Act>
        <Act className="tb-deploy" size="lg" rounded wait={1700} done="Live" iconEnd={<ArrowUpRight />} style={{ left: 58, top: 262 }}>
          Deploy
        </Act>
        <Act className="tb-next" size="md" flat wait={3000} done style={{ left: 392, top: 250 }}>
          Continue
        </Act>
      </div>
    </div>
  )
}
