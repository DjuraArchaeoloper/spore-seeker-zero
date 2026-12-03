"""Optional Chromium end-to-end checks. Run the app separately, then run this file."""
import argparse
import os
import shutil
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--url", default="http://127.0.0.1:3000")
parser.add_argument("--capture", action="store_true")
args = parser.parse_args()
captures = ROOT / "docs/screenshots"
errors = []


def capture(page, name):
    if args.capture:
        page.evaluate("document.fonts.ready")
        page.screenshot(path=captures / (name + ".png"), full_page=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or shutil.which("chromium"))
    context = browser.new_context(viewport={"width": 1440, "height": 950}, permissions=["clipboard-read", "clipboard-write"])
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(args.url)
    expect(page.locator("#result")).to_be_visible()
    capture(page, "desktop")
    print("Desktop", page.locator("#missed").inner_text(), page.locator("#worst").inner_text())
    page.get_by_role("button", name="Draft terms").click()
    expect(page.locator("#quote-info")).not_to_contain_text("Checking")
    print("Route", page.locator("#quote-info").inner_text())
    capture(page, "proposal")
    page.get_by_role("button", name="Copy terms").click()
    expect(page.locator("#feedback")).to_contain_text("copied")
    assert "Token mint:" in page.evaluate("navigator.clipboard.readText()")
    page.get_by_role("button", name="Save offer").click()
    expect(page.locator("#feedback")).to_contain_text("saved")
    page.reload()
    page.get_by_role("button", name="Saved offers").click()
    page.locator(".saved-item").click()
    with page.expect_download() as event:
        page.get_by_role("button", name="Download text").click()
    assert "Proposed payment terms" in Path(event.value.path()).read_text()
    page.get_by_role("button", name="Close", exact=True).click()

    page.locator("#token").select_option(label="Hivemapper (HONEY)")
    expect(page.locator("#token-percent")).to_contain_text("HONEY")
    page.locator("#unit").select_option("token")
    page.locator("#fee").fill("1000000")
    expect(page.locator("#result")).to_be_visible()
    page.locator("#unit").select_option("USD")
    page.locator("#fee").fill("2500")
    page.get_by_role("radio", name="30 days").check()
    expect(page.locator("#missed")).to_contain_text("30-day")
    page.locator("#split").focus()
    page.keyboard.press("End")
    expect(page.locator("#worst")).to_have_text("$2,500.00")
    page.locator("#floor").fill("3000")
    expect(page.locator("#proposal-title")).to_have_text("Review the fee")
    page.locator("#fee").fill("")
    expect(page.locator("#result")).to_be_hidden()
    page.locator("#token").select_option("custom")
    page.locator("#mint").fill("invalid")
    page.get_by_role("button", name="Load", exact=True).click()
    expect(page.locator("#error")).to_contain_text("valid Solana mint")
    page.locator("#mint").fill("HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3")
    page.get_by_role("button", name="Load", exact=True).click()
    page.locator("#fee").fill("2500")
    expect(page.locator("#token-percent")).to_contain_text("PYTH")
    expect(page.locator("#result")).to_be_visible()

    for width in (320, 390, 768, 1024):
        page.set_viewport_size({"width": width, "height": 844})
        page.reload()
        expect(page.locator("#result")).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth") == width
        if width == 390:
            capture(page, "mobile")
            page.get_by_role("button", name="Edit terms").click()
            page.get_by_label("Offered amount").fill("1750")
            page.get_by_role("radio", name="7 days").check()
            page.get_by_role("button", name="Done", exact=True).click()
            expect(page.locator("#compact-terms")).to_contain_text("$1,750")
            page.get_by_role("button", name="Draft terms").click()
            expect(page.locator(".receipt")).to_contain_text("$1,750.00")
            page.keyboard.press("Escape")
    print("Passed editable offers, currency switch, exact mint lookup, persisted terms, copy/download and four responsive widths.")

    offline = browser.new_context(offline=True)
    demo = offline.new_page()
    demo.on("pageerror", lambda error: errors.append(str(error)))
    demo.set_content((ROOT / "demo/payfold.html").read_text())
    expect(demo.locator("#status")).to_have_text("Saved data")
    demo.locator("#token").select_option(label="Pyth Network (PYTH)")
    expect(demo.locator("#token-percent")).to_contain_text("PYTH")
    demo.get_by_role("button", name="Draft terms").click()
    expect(demo.locator("#quote-info")).to_contain_text("recorded data")
    assert not errors, errors
    print("Portable demo worked offline. No uncaught browser errors.")
    browser.close()
