"""Exports Procura's logo as PNGs (mark, lockups, X avatar and banner). Run: python brand/build.py"""
import asyncio, os
from playwright.async_api import async_playwright
H = os.path.dirname(os.path.abspath(__file__)).replace("\\", "/")
LEAF = '<g transform="translate(14 14) scale(1.5)" fill="none" stroke="#0a1208" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></g>'
def mark(size, radius=16): return f'<svg width="{size}" height="{size}" viewBox="0 0 64 64"><rect width="64" height="64" rx="{radius}" fill="#b7f36b"/>{LEAF}</svg>'
CSS = f'@font-face{{font-family:Inter;font-weight:100 900;src:url("file:///{H}/../video/assets/fonts/inter.woff2")}}@font-face{{font-family:Serif;font-style:italic;src:url("file:///{H}/../video/assets/fonts/instrument-serif-italic.woff2")}}*{{margin:0;box-sizing:border-box}}body{{display:flex;align-items:center;justify-content:center;font-family:Inter}}'
def lock(size, ink): return f'<div style="display:flex;align-items:center;gap:{size*.28}px">{mark(size)}<span style="font-weight:800;font-size:{size*.9}px;letter-spacing:-.04em;color:{ink}">Procura</span></div>'
JOBS = {
 "logo-mark-1024.png": (1024, 1024, None, mark(1024, 230)),
 "logo-lockup-dark.png": (2400, 800, "#050806", lock(400, "#e9f0e6")),
 "logo-lockup-light.png": (2400, 800, "#ffffff", lock(400, "#0a1208")),
 "x-avatar-400.png": (400, 400, "#b7f36b", f'<svg width="400" height="400" viewBox="0 0 64 64"><g transform="translate(12 12) scale(1.667)" fill="none" stroke="#0a1208" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></g></svg>'),
 "x-banner-1500x500.png": (1500, 500, "#050806", f'<div style="width:1500px;height:500px;display:flex;align-items:center;justify-content:space-between;padding:0 110px;background:radial-gradient(60% 90% at 25% 50%,rgba(183,243,107,.10),transparent 70%),#050806"><div>{lock(110, "#e9f0e6")}<div style="font-family:Serif;font-style:italic;font-size:64px;color:#e9f0e6;margin-top:34px;letter-spacing:-.02em">An AI buyer that cannot overspend.</div></div></div>'),
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, (w, h, bg, body) in JOBS.items():
            pg = await b.new_page(viewport={"width": w, "height": h})
            tmp = f"{H}/_t.html"
            open(tmp, "w", encoding="utf8").write(f'<!doctype html><meta charset="utf-8"><style>{CSS}</style><body style="width:{w}px;height:{h}px;background:{bg or "transparent"}">{body}</body>')
            await pg.goto("file:///" + tmp)
            await pg.evaluate("document.fonts.ready.then(()=>document.fonts.load('800 40px Inter'))"); await pg.wait_for_timeout(400)
            await pg.screenshot(path=f"{H}/{name}", omit_background=(bg is None))
            print(name)
        await b.close()
        os.path.exists(f"{H}/_t.html") and os.remove(f"{H}/_t.html")
asyncio.run(main())
