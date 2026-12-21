import { chromium } from "playwright";
const base="http://localhost:3203", api="http://127.0.0.1:3213";
const token=(await (await fetch(`${api}/api/auth/login`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({passphrase:"admin12345"})})).json()).token;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const ctx=await browser.newContext({viewport:{width:1440,height:900}});
await ctx.addInitScript((t)=>localStorage.setItem("folio_token",t),token);
const page=await ctx.newPage();
page.on("pageerror",e=>console.log("ERR",e.message));
await page.route("**/api/admin/agent/inbox", (route) => route.fulfill({ json: [{ run: "r1", call: "c1", tool: "library.set_status", args: { slug: "x", status: "published" }, asked_at: new Date().toISOString() }] }));
await page.route("**/api/admin/agent/runs/r1/decision", (route) => route.fulfill({ status: 500, json: { error: "no" } }));
page.on("request",r=>{ if(r.url().includes("agent")) console.log(r.method(), r.url()); });
await page.goto(`${base}/admin/assistant/inbox`,{waitUntil:"networkidle"});
await page.waitForTimeout(1000);
await page.screenshot({path:"/tmp/claude-0/shots/inbox.png"});
const b=page.locator(".ag-inbox .k-btn.go"); console.log("accept buttons", await b.count());
if(await b.count()){ await b.first().click(); await page.waitForTimeout(1500); await page.screenshot({path:"/tmp/claude-0/shots/inbox2.png"}); console.log(await page.locator("[data-tile=refused-note]").count()); }
await browser.close();
