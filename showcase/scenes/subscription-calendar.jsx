// Subscription Calendar: a month of bills. A day opens into its bill, to pay; an empty day into what can be added.
// The month is set so that today's bill (Notion, the 8th) sits where its card will open, and the 16th,
// the middle of the grid, is free to add to.
import React, { useLayoutEffect, useRef, useState } from "react"
import { SubscriptionCalendar } from "@/components/craft/subscription-calendar"

const SUBSCRIPTIONS = [
  { id: "netflix", day: 2, since: "2026-03", paid: true },
  { id: "supabase", day: 6, since: "2026-08", paid: true },
  { id: "notion", day: 8, since: "2025-10" },
  { id: "spotify", day: 14, since: "2025-04" },
  { id: "linkedin", day: 24, since: "2026-10" },
  { id: "make", day: 27, since: "2026-07" },
  { id: "openai", day: 30, since: "2026-01" },
]
const receiptFont = { "--rc-mono": "var(--font-geist-mono)" }

export default function Scene() {
  const box = useRef(null)
  const [top, setTop] = useState(72)
  // The card of a day opens in the middle of the page: the middle of the grid goes there too.
  useLayoutEffect(() => {
    const place = () => {
      const days = box.current?.querySelector(".rc__days")
      if (!days || document.querySelector(".rc__over")) return
      const rect = days.getBoundingClientRect()
      const wrong = window.innerHeight / 2 - (rect.top + rect.height / 2)
      if (Math.abs(wrong) > 0.5) setTop((now) => Math.round(now + wrong))
    }
    place()
    document.fonts.ready.then(place)
  }, [])
  return (
    <div className="set sc-set">
      <div ref={box} className="sc-box" style={{ top }}>
        <SubscriptionCalendar today="2026-12-08" subscriptions={SUBSCRIPTIONS} style={receiptFont} />
      </div>
    </div>
  )
}
