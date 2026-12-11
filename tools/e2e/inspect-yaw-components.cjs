const fs = require('fs'), path = require('path');
const dir = process.argv[2];
for (let lane=1; lane<=5; lane++) {
  const p = path.join(dir, `lane-${lane}.json`);
  if (!fs.existsSync(p)) continue;
  const r = JSON.parse(fs.readFileSync(p,'utf8'));
  let contact=0, guideMax=0, wvMax=0, wtMax=0;
  let contactFrames=0, totalFrames=r.length;
  const samples=[];
  for (let i=1;i<r.length;i++) {
    const c=r[i];
    contactFrames += c.wallContacts>0?1:0;
    guideMax=Math.max(guideMax,Math.abs(c.guideYawDelta||0));
    wvMax=Math.max(wvMax,Math.abs(c.wallVelocityYawDelta||0));
    wtMax=Math.max(wtMax,Math.abs(c.wallTangentYawDelta||0));
  }
  console.log(`lane ${lane}: frames=${totalFrames} contactFrames=${contactFrames} (${(contactFrames/totalFrames*100).toFixed(1)}%) guideMaxDeg=${(guideMax*180/Math.PI).toFixed(2)} wvMaxDeg=${(wvMax*180/Math.PI).toFixed(2)} wtMaxDeg=${(wtMax*180/Math.PI).toFixed(2)}`);
}
