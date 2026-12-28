// Feature Cards: a features grid of eight live scenes, the way a landing page lays them out.
// Each scene keeps its own time from the moment it mounts, so the plan cues a tile (remounts it)
// to start its cycle on the film's clock: window.__cue() for all of them, window.__cue("diff") for one.
import React, { useEffect, useState } from "react"
import { flushSync } from "react-dom"
import {
  AgentScene,
  ApprovalScene,
  AppsScene,
  ComposerScene,
  DiffScene,
  FeatureTile,
  FleetScene,
  RunScene,
  VoiceScene,
} from "@/components/craft/feature-cards"

const TILES = [
  { id: "agents", title: "Agents you can watch", description: "Who is on the task, how far along it is, and what it has cost.", Scene: AgentScene },
  { id: "composer", title: "Works where your files are", description: "Point it at a folder, connect your apps, and ask.", Scene: ComposerScene },
  { id: "diff", title: "Changes you can read", description: "Edits arrive as a diff, line by line, ready to review.", Scene: DiffScene },
  { id: "voice", title: "Talk instead of typing", description: "Hold a key and speak. The words land where the cursor is.", Scene: VoiceScene },
  { id: "run", title: "A plan you can follow", description: "Every step, the app it touched, and how long it took.", Scene: RunScene },
  { id: "approval", title: "Asks before it acts", description: "Anything that ships, sends or deletes waits for you.", Scene: ApprovalScene },
  { id: "apps", title: "Your apps, connected", description: "Switch on the tools the agents are allowed to use.", Scene: AppsScene },
  { id: "fleet", title: "Run them side by side", description: "Twenty agents at once, each on its own task.", Scene: FleetScene },
]

export default function Scene() {
  const [takes, setTakes] = useState({})
  useEffect(() => {
    window.__cue = (id) =>
      flushSync(() =>
        setTakes((now) => {
          const next = { ...now }
          for (const tile of TILES) if (!id || tile.id === id) next[tile.id] = (now[tile.id] ?? 0) + 1
          return next
        })
      )
  }, [])

  return (
    <div className="set fc-page">
      <div className="fc-wrap">
        <header className="fc-head">
          <p className="fc-eyebrow">Features</p>
          <h2>Everything your agents do, where you can see it.</h2>
          <p className="fc-lede">Eight small windows onto the work: who is on it, what it touched, and what it wants from you.</p>
        </header>
        <div className="fc-grid">
          {TILES.map(({ id, title, description, Scene: Tile }) => (
            <FeatureTile key={id} className={`fc-tile fc-${id}`} title={title} description={description}>
              <Tile key={takes[id] ?? 0} />
            </FeatureTile>
          ))}
        </div>
      </div>
    </div>
  )
}
