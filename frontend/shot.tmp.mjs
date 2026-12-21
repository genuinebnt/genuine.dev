import { chromium } from "playwright";
const base="http://localhost:3203", api="http://127.0.0.1:3213";
const token=(await (await fetch(`${api}/api/auth/login`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({passphrase:"admin12345"})})).json()).token;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
for (const [name,vp,touch] of [["desktop",{width:1440,height:900},false],["phone",{width:390,height:844},true]]) {
  const ctx=await browser.newContext({viewport:vp,hasTouch:touch,isMobile:touch});
  await ctx.addInitScript((t)=>localStorage.setItem("folio_token",t),token);
  const page=await ctx.newPage();
  page.on("pageerror",e=>console.log("ERR",e.message));
  await page.goto(`${base}/admin`,{waitUntil:"networkidle"});
  await page.waitForTimeout(1500);
  await page.screenshot({path:`/tmp/claude-0/shots/library-${name}.png`});
  const f=page.locator('input[aria-label="Changed since"]');
  if (await f.count()) { await f.fill("10 dec"); await f.press("Enter"); await page.waitForTimeout(300); await page.locator('button[aria-label*="open the month"]').first().click(); await page.waitForTimeout(400); await page.screenshot({path:`/tmp/claude-0/shots/library-since-${name}.png`}); }
  else console.log("no field on", name);
  await ctx.close();
}
await browser.close();
