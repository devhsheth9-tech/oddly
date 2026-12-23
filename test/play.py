"""Plays the real game in a real browser. python3 test/play.py http://127.0.0.1:8799 [--shots DIR]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
B=sys.argv[1]; D=sys.argv[3] if len(sys.argv)>3 else '/tmp'
BOT='''async ({mode,seed,stop})=>{const E=await import('/engine.js');const sleep=ms=>new Promise(r=>setTimeout(r,ms));let n=0,shown=-1;
 const run=new E.Run(mode,seed,false);
 while(document.querySelector('.game')){const b=document.querySelector('.board');if(!b||!document.querySelector('.tile')||b.dataset.used){await sleep(30);continue}
  await sleep(430+Math.random()*420);const tiles=[...document.querySelectorAll('.tile')];if(!tiles.length||!document.contains(b))continue;const p=E.puzzleFor(mode,seed,n);if(p.count!==tiles.length){return 'mismatch at '+n}
  const right=n<stop,i=right?p.odd:(p.odd+1)%p.count;b.dataset.used=1;tiles[i].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0}));if(right||mode!=='rush')n++;else b.dataset.used='';}
 return n}'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); errs=[]
    async def page(w,h,touch=False):
      c=await b.new_context(viewport={'width':w,'height':h},has_touch=touch); await c.grant_permissions(['clipboard-read','clipboard-write'])
      g=await c.new_page(); g.on('pageerror',lambda e:errs.append(str(e))); return g
    async def play(g,mode,stop,name=None,off=False):
      await g.goto(B); seed=None
      if off: await g.click(f'[data-mode={mode}]')
      else:
        async with g.expect_response(lambda r:'/api/start' in r.url) as r: await g.click(f'[data-mode={mode}]')
        seed=(await (await r.value).json())['seed']
      await g.wait_for_selector('.tile')
      if off: seed='daily-'+(await g.evaluate('new Date().toISOString().slice(0,10)'))
      n=await g.evaluate(BOT,{'mode':mode,'seed':seed,'stop':stop})
      await g.wait_for_selector('#rank'); await g.wait_for_timeout(1300)
      print(mode,n,'|',(await g.inner_text('.over .big')),'|',(await g.inner_text('.over ul')).replace('\n',' / '))
      if name: await g.screenshot(path=f'{D}/{name}.png')
    ph=await page(390,844,True); tb=await page(820,1180,True); cb=await page(1366,768); sm=await page(320,568,True); ls=await page(844,390,True)
    await asyncio.gather(play(ph,'daily',8,'r_daily'),play(tb,'onelife',9,'r_onelife'),play(cb,'shades',7,'r_shades'),play(sm,'misfit',4,'r_misfit'),play(ls,'rush',6,'r_rush'))
    await ph.goto(B); await ph.click('[data-mode=daily]'); print('daily again:',await ph.inner_text('.over h2')); await ph.click('[data-a=share]'); await ph.wait_for_timeout(200); print(await ph.inner_text('#toast'))
    for h in ['board','stats','options','plus','privacy','rooms']:
      await ph.goto(B+'/#'+h); await ph.wait_for_timeout(500); await ph.screenshot(path=f'{D}/p_{h}.png')
      for g in (sm,cb,tb,ls):
        await g.goto(B+'/#'+h); await g.wait_for_timeout(120)
        if await g.evaluate('document.documentElement.scrollWidth>innerWidth+1'): print('sideways scroll',h,g.viewport_size)
    # keyboard only
    await cb.goto(B); await cb.reload(); await cb.focus('[data-mode=chill]'); await cb.keyboard.press('Enter'); await cb.wait_for_selector('.tile'); await cb.keyboard.press('ArrowRight'); await cb.keyboard.press('ArrowRight'); await cb.keyboard.press('Enter'); await cb.wait_for_timeout(100); print('keyboard:',await cb.inner_text('.say')); await cb.keyboard.press('Escape'); await cb.wait_for_selector('.home')
    # rooms in two real browsers
    await ph.goto(B+'/#rooms'); await ph.reload(); await ph.click('#make'); await ph.wait_for_selector('.code'); link=await ph.evaluate('location.href')
    await tb.goto(link); await tb.reload(); await tb.wait_for_selector('.crew li:nth-child(2)'); await ph.wait_for_selector('.crew li:nth-child(2)'); await ph.screenshot(path=f'{D}/rm_lobby.png'); await ph.click('#go')
    await ph.wait_for_selector('.tile'); await ph.screenshot(path=f'{D}/rm_play.png')
    await ph.reload(); await ph.wait_for_selector('.tile'); print('rejoined a round after reloading the page')
    await ph.wait_for_selector('.list',timeout=20000); await ph.screenshot(path=f'{D}/rm_stand.png')
    # server gone
    off=await page(390,844,True); await off.goto(B); await off.route('**/api/**',lambda r:r.abort()); await play_off(off,D)
    print('errors:',errs); await b.close()
async def play_off(g,D):
  await g.evaluate("location.hash='board'"); await g.wait_for_timeout(300); print('offline board:',(await g.inner_text('.list'))); await g.evaluate("location.hash=''"); await g.wait_for_selector('.home')
  await g.click('[data-mode=daily]'); await g.wait_for_selector('.tile'); day=await g.evaluate('new Date().toISOString().slice(0,10)')
  await g.evaluate(BOT,{'mode':'daily','seed':'daily-'+day,'stop':10}); await g.wait_for_selector('#rank'); await g.wait_for_timeout(300); print('offline game:',(await g.inner_text('.over ul')).replace('\n',' / '))
asyncio.run(main())
