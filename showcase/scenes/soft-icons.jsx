// Soft Icons: twelve icons, each a button that turns it into its alternate. The site's own demo,
// whole: the grid on the left, its settings on the right, and "Turn all" for the lot at once.
import React from "react"
import { SoftIconsDemo } from "@/components/craft-page/soft-icons-demo"

export default function Scene() {
  return (
    <div className="set si-set">
      <div className="si">
        <SoftIconsDemo />
      </div>
    </div>
  )
}
