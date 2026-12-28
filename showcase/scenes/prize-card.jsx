// Prize Card: hold the button and the prize opens. ?variant=vault picks which.
import React from "react"
import { PrizeCard } from "@/components/craft/prize-card"

export default function Scene({ params }) {
  return (
    <div className="set">
      <div style={{ width: 416 }}>
        <PrizeCard variant={params.get("variant") ?? "vault"} tone="auto" />
      </div>
    </div>
  )
}
