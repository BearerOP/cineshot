import React from "react";export default React.forwardRef(({href,prefetch,...p},r)=><a ref={r} href={typeof href==="string"?href:"#"} {...p}/>);
