const { chromium } = require("E:/mini4qu/node_modules/.pnpm/playwright@1.65.2/node_modules/playwright");
const fs=require("node:fs");
(async()=>{
  const b=await chromium.launch({headless:true,executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  const p=await b.newPage({viewport:{width:1600,height:900}});
  await p.goto("http://127.0.0.1:3100/",{waitUntil:"domcontentloaded",timeout:30000});
  const res=await p.evaluate(async()=>{
    const img=new Image();await new Promise((r,j)=>{img.onload=r;img.onerror=j;img.src="/ref/official.png?v="+Math.random();});
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;
    const x=c.getContext("2d");x.drawImage(img,0,0);
    const d=x.getImageData(0,0,img.width,img.height).data;
    const lum=(px,py)=>{const i=(py*img.width+px)*4;return (d[i]+d[i+1]+d[i+2])/3;};
    // 检测赛道上下粗黑外框：在 x=100 列，y 从 250..500 找连续黑线
    const col=[];
    for(let py=250;py<500;py++){let cnt=0;for(let px=100;px<1100;px+=20){if(lum(px,py)<90)cnt++;}col.push({y:py,cnt});}
    // 赛道外框是整行都很黑的行
    const darkRows=col.filter(r=>r.cnt>40).map(r=>r.y);
    return {darkRows};
  });
  console.log("官方图深色行:",JSON.stringify(res.darkRows));
  await b.close();
})().catch(e=>{console.error(e.message);process.exitCode=1;});
