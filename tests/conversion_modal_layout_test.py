"""Isolated Chromium layout fixture (not a mounted React application).
Requires Python Playwright and Chromium. Run from merged frontend/backend tree.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
root = Path(__file__).resolve().parents[1]
styles = '\n'.join((root / p).read_text() for p in [
    'src/App.css', 'src/components/modals/ConfirmModal.css',
    'src/components/numbering/DocumentNumberField.css',
    'src/components/numbering/ChangeDocumentNumber.css',
    'src/components/numbering/ConversionNumber.css'])
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    count = 0
    for theme in ['light', 'dark']:
        for w, h in [(360,640),(480,600),(768,800),(1280,720),(1600,900)]:
            page.set_viewport_size({'width':w, 'height':h})
            page.set_content(f'''<style>{styles}</style><div class="cm-backdrop cm-visible"><div class="cm-modal cm-modal-wide cm-modal-in theme-{theme}"><div class="cm-icon-wrap" style="background:#10b98120;color:#10b981">✓</div><h3 class="cm-title">Convert to Invoice</h3><p class="cm-message">This proforma has been sent but has not been approved. You can still convert it to a final invoice. No additional email will be sent. The proforma will be marked as converted. Stock will be deducted when the invoice is finalized.</p><div class="cm-extra-content"><div class="dn-conversion"><div class="dn-conversion-source"><span>Source document</span><strong>PRO/2026/001</strong></div><label class="dn-conversion-label">Destination document number<input class="dn-number-input" value="INV/2026/001" aria-invalid="false"></label><div class="dn-conversion-actions"><button class="dn-number-mode">Match source</button><button class="dn-number-mode">Use next automatic</button></div><div class="dn-number-status dn-conversion-success">Number is available.</div><small>Existing source and financial records will follow the normal conversion workflow.</small></div></div><div class="cm-actions"><button class="cm-btn cm-cancel">Cancel</button><button class="cm-btn cm-confirm variant-success">Convert to Invoice</button></div></div></div>''')
            page.wait_for_timeout(300)
            measurements = page.evaluate('''() => {let m=document.querySelector('.cm-modal'), i=document.querySelector('.dn-number-input'),b=document.querySelector('.dn-number-mode'),a=document.querySelector('.dn-conversion-actions'),r=m.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right,top:r.top,bottom:r.bottom,scroll:m.scrollWidth,client:m.clientWidth,inputBorder:getComputedStyle(i).borderTopWidth,buttonBorder:getComputedStyle(b).borderTopWidth,inputSize:getComputedStyle(i).fontSize,buttonSize:getComputedStyle(b).fontSize,actionsFit:a.scrollWidth<=a.clientWidth};}''')
            assert measurements['inputBorder'] == measurements['buttonBorder'] == '1px', measurements
            assert measurements['inputSize']=='13px' and measurements['buttonSize']=='12px', measurements
            assert measurements['scroll']<=measurements['client']+1 and measurements['actionsFit'], measurements
            assert measurements['left']>=0 and measurements['right']<=w and measurements['top']>=0 and measurements['bottom']<=h, measurements
            if w>=768: assert measurements['width']==560, measurements
            count += 1
            print(theme,w,h,round(measurements['width']),round(measurements['height']))
    browser.close()
    print(f'{count} isolated Chromium layout checks passed')
