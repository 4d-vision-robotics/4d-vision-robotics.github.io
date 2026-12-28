/* Depth samples for the subpixel experiment. Row indices increase downwards.
   Each neighborhood is wholly inside the image and has a visible center. */
(function (root, H) {
  "use strict";
  const cases = [
    {target:"stud", k:0, name:"Stud · 00", note:"The lid lies flat. Compare the two slice directions."},
    {target:"stud", k:15, name:"Stud · 15", note:"The outer face turns toward a grazing angle. Look for curvature."},
    {target:"stud", k:16, name:"Stud · 16", note:"The panel is nearly edge on. Does a shared block imply a shared face?"},
    {target:"deck", k:72, name:"Deck · 72", note:"The lid approaches the deck mark. Sample toward the top of the image."}
  ];
  const widths = [.125,.25,.5,1];
  const sizes = [9,17];
  const names = {
    panel:["−x edge","+x edge","rim","hinge edge","inner face","outer face"],
    carrier:["−x side","+x side","front","back","bottom","deck"]
  };
  function face(scene,hit) {
    const n=scene.links[hit.material.link].express(hit.normal);
    const i=n.findIndex(x=>Math.abs(x)>.999999);
    return hit.name+" · "+(names[hit.name]?.[2*i+Number(n[i]>0)] || hit.material.link);
  }
  function sample(which,half,n) {
    if (!Number.isInteger(which) || !cases[which] || !widths.includes(half) || !sizes.includes(n))
      throw new RangeError("Unknown neighborhood");
    const info=cases[which], s=H.frame(info.k), obs=s.observe(H.targets[info.target]);
    if (obs.state!=="visible") throw new Error("Expected a visible center");
    const z=obs.pixel.depth, r=(n-1)/2;
    const shift=i=>i*half/r;
    // Inverse depth on the plane is affine. Positive depths at all four
    // corners suffice to certify that this particular box contains no pole.
    const corners=[];
    for (const i of [-1,1]) for (const j of [-1,1]) {
      const change=H.sampleAt(s.k,obs,i*half,j*half)?.plane;
      if (!Number.isFinite(change)) throw new RangeError("Unbounded support plane");
      corners.push(z+change);
    }
    const lo=Math.min(...corners), hi=Math.max(...corners);
    let same=0, missed=0, out=0, sum=0;
    const rows=[];
    for (let j=-r;j<=r;j++) {
      const row=[];
      for (let i=-r;i<=r;i++) {
        const a=H.sampleAt(s.k,obs,shift(i),shift(j));
        const depth=a.sample.depth, inside=depth>=lo-1e-7 && depth<=hi+1e-7;
        if (a.same) {
          same++;
          sum+=Math.abs(depth-(z+a.linear));
          if (!inside) out++;
        } else if (inside) missed++;
        row.push({i,j,du:a.du,dv:a.dv,depth,shift:a.shift,linear:a.linear,plane:a.plane,
          same:a.same,inside,face:face(s,a.sample),kind:a.same?"same":inside?"missed":"flagged"});
      }
      rows.push(row);
    }
    const cell=(i,j)=>rows[j+r][i+r];
    function slice(i,j,axis) {
      return axis==="v" ? rows.map(row=>row[i+r]) : rows[j+r];
    }
    return {info,half,n,r,z,lo,hi,face:face(s,obs.hit),pixel:obs.pixel,
      gradient:H.sampleAt(s.k,obs,0,0).gradient,rows,cell,slice,
      same,missed,changed:n*n-same,out,mae:sum/same};
  }
  const api={sample,cases,widths,sizes};
  if (typeof module!=="undefined" && module.exports) module.exports=api;
  else root.PixelStudy=api;
})(globalThis,typeof module!=="undefined" && module.exports ? require("./model.js") : globalThis.Hinge);
