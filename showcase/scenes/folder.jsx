// Folder: four folders on a shelf, one open at a time, as on the site.
// The site's shelf asks Next's image optimiser for its copies, which the stage does not have,
// so this is the same shelf with the same photographs, given to the real component from /public.
import React, { useState } from "react"
import { Folder, FOLDER_TINTS } from "@/components/craft/folder"

const files = (...names) => names.map((name) => ({ src: `/images/photography/${name}.jpg` }))
const folders = [
  { id: "outdoors", name: "Outdoors", tint: "blue", files: files("img-2596", "img-4929", "img-0686", "img-7301"), count: 24 },
  { id: "city", name: "City", tint: "sand", files: files("img-6855", "img-6327", "img-7141"), count: 12 },
  { id: "evenings", name: "Evenings", tint: "rose", files: files("img-3445", "img-8177", "img-5550") },
  { id: "new", name: "New folder", tint: "graphite", files: [] },
]

export default function Scene() {
  const [open, setOpen] = useState(null)
  return (
    <div className="set">
      <div className="fs-page">
        <header className="fs-head">
          <span className="fs-title">Pictures</span>
          <span className="fs-meta">4 folders · 39 items</span>
        </header>
        <div className="fs-shelf">
          {folders.map((folder) => (
            <span key={folder.id} className="fs-slot" data-f={folder.id}>
              <Folder
                name={folder.name}
                files={folder.files}
                count={folder.count}
                size={176}
                color={FOLDER_TINTS[folder.tint]}
                open={open === folder.id}
                onOpenChange={(next) => setOpen(next ? folder.id : null)}
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
