const { chromium } = require("E:/mini4qu/node_modules/.pnpm/playwright@1.65.2/node_modules/playwright");
const fs=require("node:fs");
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  const p=await b.newPage({viewport:{width:1440,height:1000},deviceScaleFactor:1});
  await p.goto("http://127.0.0.1:3100/models/musasabi-changer",{waitUntil:"domcontentloaded",timeout:30000});
  await p.waitForTimeout(2000);
  // 检测 canvas 里赛道灰带边界
  const bounds=await p.evaluate(()=>{
    const c=document.querySelectorAll("canvas")[0];const ctx=c.getContext("2d");
    const d=ctx.getImageData(0,0,c.width,c.height).data;
    // 赛道底色是浅灰蓝 (r~210-230,g~220-235,b~235-245)，找这个区域
    let minX=9999,minY=9999,maxX=0,maxY=0;
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
      const i=(y*c.width+x)*4,r=d[i],g=d[i+1],bl=d[i+2];
      // 赛道灰蓝底色
      if(r>195&&r<235&&g>205&&g<240&&bl>215&&bl<250&&Math.abs(r-g)<20){
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
      }
    }
    return {w:c.width,h:c.height,minX,minY,maxX,maxY};
  });
  console.log("track bounds in canvas:",JSON.stringify(bounds));
  fs.writeFileSync("E:/mini4qu/tools/e2e/artifacts/bounds.json",JSON.stringify(bounds));
  await b.close();
})().catch(e=>{console.error(e.message);process.exitCode=1;});
