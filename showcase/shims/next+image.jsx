import React from "react";
// next/image, as a plain <img>: the stage has no image optimiser.
export default React.forwardRef(({ src, alt = "", fill, priority, quality, placeholder, blurDataURL, loader, unoptimized, sizes, style, ...p }, r) => (
  <img ref={r} src={typeof src === "string" ? src : src?.src} alt={alt} style={fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style } : style} {...p} />
));
