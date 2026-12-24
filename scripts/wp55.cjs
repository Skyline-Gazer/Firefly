const { chromium } = require('@playwright/test');
const fs=require('node:fs');
(async()=>{
const b=await chromium.launch({channel:'chrome'});
try{
for(const width of [390,1440])for(const route of ['/','/posts/guide/'])for(let i=0;i<6;i++)for(const port of (i%2?[8081,8080]:[8080,8081])){const mode='off';
const p=await b.newPage({viewport:{width,height:width===390?844:900},deviceScaleFactor:width===390?2:1});
await p.route('**/*', r=>r.request().url().startsWith('http://127.0.0.1:'+port+'/')?r.continue():r.abort());
await p.addInitScript(mode=>{
const random=Math.random; Math.random=()=>document.currentScript?.textContent.includes('getVisibleSlides')?0.01:random();
localStorage.bannerCarouselEnabled=String(mode!=='off');
if(mode==='cancel'){const idle=window.requestIdleCallback.bind(window);window.requestIdleCallback=(fn,opt)=>idle(d=>{localStorage.bannerCarouselEnabled='false';fn(d)},opt)}
window.metrics={lcp:0,cls:0};let first=-Infinity,last=-Infinity,total=0;
new PerformanceObserver(l=>{for(let e of l.getEntries())metrics.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
new PerformanceObserver(l=>{for(let e of l.getEntries())if(!e.hadRecentInput){if(e.startTime-last>=1000||e.startTime-first>=5000){first=e.startTime;total=0}last=e.startTime;total+=e.value;metrics.cls=Math.max(metrics.cls,total)}}).observe({type:'layout-shift',buffered:true})
},mode);
await p.goto('http://127.0.0.1:'+port+route);
await p.waitForTimeout(1700);
const x=await p.evaluate(()=>{let a=performance.getEntriesByType('resource').filter(e=>e.initiatorType==='img'||/\.(webp|avif|png|jpg)$/.test(e.name));const img=document.querySelector('.slide-item.active img');return {...metrics,count:a.length,bytes:a.reduce((s,e)=>s+e.transferSize,0),wall:a.filter(e=>/\/[md]\d+\./.test(e.name)).map(e=>[e.name.split('/').pop(),e.transferSize]),priority:img?.fetchPriority,visible:!!img?.naturalWidth&&img.getBoundingClientRect().width>0,lazy:document.querySelectorAll('img[loading=lazy]').length}});
if(!x.lcp||!x.visible) console.warn('Check visibility or timing',width,route,mode);
console.log('WP55',port,width,route,mode,i,JSON.stringify(x));
if(!i&&mode==='off')await p.screenshot({path:'shots/'+port+'-'+width+(route==='/'?'home':'post')+'.png'});
if(width===390&&route!=='/'&&mode==='off'&&!i){
await p.setViewportSize({width:1440,height:900});await p.waitForTimeout(500);
console.log('EXPAND',await p.evaluate(()=>[...document.querySelectorAll('.slide-item.active img')].filter(el=>el.offsetWidth&&el.naturalWidth).map(el=>el.currentSrc)));
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{document.documentElement.dataset.wallpaperMode='fullscreen';window.dispatchEvent(new CustomEvent('wallpaperModeChange',{detail:{mode:'fullscreen'}}))});await p.waitForTimeout(500);
console.log('FULLSCREEN',port,await p.evaluate(()=>document.getElementById('wallpaper-wrapper').offsetWidth),await p.evaluate(()=>[...document.querySelectorAll('.slide-item.active img')].filter(el=>el.offsetWidth&&el.naturalWidth).map(el=>el.currentSrc)));
}
if(width===390&&route!=='/'&&!i){await p.evaluate(()=>document.getElementById('wallpaper-wrapper').style.setProperty('display','block','important'));await p.waitForTimeout(500);console.log('REVEAL',port,await p.evaluate(()=>[...document.querySelectorAll('.slide-item.active img')].filter(el=>el.offsetWidth&&el.naturalWidth).map(el=>el.currentSrc)))}
await p.close();
}
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})