import React from "react";export default (load)=>{const L=React.lazy(()=>load().then(m=>({default:m.default||m})));return p=><React.Suspense fallback={null}><L {...p}/></React.Suspense>};
