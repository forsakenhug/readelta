"""Real Chromium QA for the static demo. Optional: requires Python Playwright and Chromium."""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from functools import partial
from pathlib import Path
import os
from threading import Thread
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1]
server = ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=str(root / "docs")))
Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_port}/"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None)
    for width,height in [(1440,1000),(390,844),(320,700)]:
        page = browser.new_page(viewport={"width":width,"height":height})
        errors=[]
        external=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("request",lambda req: external.append(req.url) if not req.url.startswith(url) else None)
        page.goto(url)
        page.get_by_role("button",name="Try a sample session").click()
        page.get_by_text("Session overview",exact=True).wait_for()
        assert page.locator(".track").count()==5
        assert page.locator(".stat strong").all_text_contents()==["3","1","1","5"]
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        if width==1440:
            page.screenshot(path=str(root / "docs/preview.png"),full_page=True)
        page.get_by_role("button",name="Added",exact=True).click()
        assert page.locator(".track").count()==1
        assert "Room ambience" in page.locator(".track").inner_text()
        page.locator(".track summary").click()
        assert page.get_by_text("ADDED: Room take",exact=True).is_visible()
        with page.expect_download() as download:
            page.get_by_role("button",name="Export notes").click()
        with TemporaryDirectory() as d:
            out=Path(d)/"notes.txt";download.value.save_as(out)
            text=out.read_text(encoding="utf-8")
            assert "Room ambience" not in text and "ADDED: Track" in text
        page.locator("#before").set_input_files(str(root / "fixtures/mix-v1.rpp"))
        page.locator("#after").set_input_files(str(root / "fixtures/mix-v2.rpp"))
        page.get_by_role("button",name="Compare",exact=False).click()
        page.locator("#notice").get_by_text("Files read locally.",exact=False).wait_for()
        assert page.locator(".track").count()==5
        assert not errors, errors
        assert not external, external
        print(f"{width}px: demo, filters, expand, redacted export, real file selection, no page errors/remote network, no overflow PASS")
        if width==390:page.screenshot(path=str(root / "docs/preview-mobile.png"),full_page=True)
        page.close()
    browser.close()
server.shutdown()
