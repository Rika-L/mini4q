const task = await taskSpace("sim3d lanes physics final");
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(7000);
let allOk = true;
for (const lane of [1,2,3,4,5]) {
  await page.click(`button[title="第 ${lane} 车道"]`, { label: `lane ${lane}` });
  await page.waitForTimeout(1800);
  await page.click('button[aria-label="播放"]', { label: "play" }).catch(()=>{});
  let wrong=0,rayMiss=0,n=0,maxDist=0;
  for(let i=0;i<10;i++){
    await page.waitForTimeout(350);
    const d=await page.evaluate(()=>window.__sim3dE2E);
    if(!d)continue;
    const near=d.distances.indexOf(Math.min(...d.distances))+1;
    if(near!==lane) wrong++;
    if(!d.hit)rayMiss++;
    maxDist=Math.max(maxDist,d.distances[lane-1]);
    n++;
  }
  console.log(`lane${lane}: wrong=${wrong}/${n} rayMiss=${rayMiss}/${n} maxDist=${maxDist.toFixed(3)}`);
  if(wrong>0) allOk=false;
}
console.log("ALL LANES OK:", allOk);
await task.finish({ keep: ["p1"] });
