import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium" });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto("http://127.0.0.1:3000/writing", { waitUntil: "networkidle" });
console.log(await p.evaluate(() => [location.href, document.querySelectorAll(".k-pc").length, [...document.querySelectorAll("button")].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 25).join("|")]));
