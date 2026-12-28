// Toast: the real ToastContainer over a quiet deployments page. Notifications arrive on their own
// (window.__toast.info / success / warning), stack, fan out under the pointer, and one is dismissed.
import React, { useEffect, useState } from "react"
import { ToastContainer } from "@/components/craft/toast-container"
import { useToast } from "@/hooks/use-toast-notification"

const ROWS = [
  ["Tighten the seek preview", "main", "a3f9c21", "now"],
  ["Card Spread opens into an arc", "main", "c4fa395", "2h"],
  ["Prize Card: a mail envelope", "main", "552343c", "5h"],
  ["Subscription Calendar", "main", "ee031bd", "1d"],
  ["Line Laptop types to itself", "preview", "0bcb9f8", "2d"],
]

export default function Scene() {
  const { toasts, info, success, warning, removeToast } = useToast()
  const [live, setLive] = useState(false)

  useEffect(() => {
    // duration 0: nothing leaves by itself, the plan decides
    window.__toast = {
      info: (title, message) => info(title, message, undefined, 0),
      success: (title, message) => { success(title, message, undefined, 0); setLive(true) },
      warning: (title, message) => warning(title, message, undefined, 0),
    }
  }, [info, success, warning])

  return (
    <div className="set tst">
      <main className="tst-page">
        <p className="tst-crumb">bearerop.in <span>/</span> Production</p>
        <h1>Deployments</h1>
        <ul>
          {ROWS.map(([title, branch, hash, when], i) => (
            <li key={hash}>
              <i data-state={i === 0 && !live ? "building" : "ready"} />
              <b>{title}</b>
              <code>{branch}</code>
              <code>{hash}</code>
              <em>{i === 0 ? (live ? "Ready" : "Building") : "Ready"}</em>
              <time>{when}</time>
            </li>
          ))}
        </ul>
      </main>
      {/* Where the camera looks before anything is there: the resting toast, and the fanned stack */}
      <div className="tst-slot" aria-hidden />
      <div className="tst-fan" aria-hidden />
      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  )
}
