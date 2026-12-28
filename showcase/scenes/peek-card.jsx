// Peek Card: five links that share one hover card. It grows out of the first link pointed at,
// follows the pointer along the row, swings behind it, and changes height to fit each link.
// The links and cards are the site demo's, with a stand-in address for the email.
import React from "react"
import { FileText, Mail } from "lucide-react"
import { ActionPeek, Peek, PeekGroup, ProfilePeek } from "@/components/craft/peek-card"
import { LinkedinIcon, XIcon } from "@/components/brand-icons"
import { GithubMark } from "@/components/github-mark"
import { Button } from "@/components/ds/button"
import { xProfile } from "@/lib/x-profile"

const EMAIL = "hello@example.com"

// The stage has no clipboard permission: the copy lands nowhere, and the button still answers.
if (typeof navigator !== "undefined") {
  try {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.resolve() } })
  } catch {}
}

const LINKS = [
  {
    name: "X",
    icon: XIcon,
    card: (
      <ProfilePeek
        avatar={xProfile.avatar}
        name={xProfile.name}
        handle="@ankit_twt"
        bio={xProfile.bio}
        stats={[
          { value: xProfile.following, label: "Following" },
          { value: xProfile.followers, label: "Followers" },
        ]}
      />
    ),
  },
  {
    name: "LinkedIn",
    icon: LinkedinIcon,
    card: <ProfilePeek avatar="/images/avatar-photo.jpg" name="Ankit Yadav" bio="Founding Frontend and App Developer" />,
  },
  {
    name: "GitHub",
    icon: GithubMark,
    card: <ProfilePeek avatar="/images/gabimaru.jpg" name="Ankit Yadav" handle="@BearerOP" />,
  },
  {
    name: "Email",
    icon: Mail,
    card: <ActionPeek icon={<Mail />} title="Email" detail={EMAIL} label="Copy mail" copy={EMAIL} />,
  },
  {
    name: "Resume",
    icon: FileText,
    card: <ActionPeek icon={<FileText />} title="Resume" detail="Read it here, or download the PDF" label="View resume" href="#resume" />,
  },
]

export default function Scene() {
  return (
    <div className="set pk-page">
      <section className="pk-wrap">
        <p className="pk-eyebrow">Contact</p>
        <h2>Say hello, wherever you already are.</h2>
        <p className="pk-lede">Point at a link to see where it leads before you follow it.</p>
        <div className="pk-links">
          <PeekGroup cardClassName="peek-sheet">
            {LINKS.map(({ name, icon: Icon, card }) => (
              <span key={name} className={`pk-link pk-${name.toLowerCase()}`}>
                <Peek card={card}>
                  <Button href={`#${name.toLowerCase()}`} icon={<Icon className="size-4" />}>
                    {name}
                  </Button>
                </Peek>
              </span>
            ))}
          </PeekGroup>
        </div>
        <p className="pk-foot">
          <span>Replies within a day</span>
          <span>Open to freelance and full-time work</span>
        </p>
      </section>
    </div>
  )
}
