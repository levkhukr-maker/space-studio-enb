/* SPACE STUDIO — user-confirmed file downloads
 * No hidden/programmatic clicks: the visitor explicitly clicks the visible link.
 */
(() => {
  'use strict';

  let activeUrl = null;

  function download(blob, filename, fallbackTarget) {
    if (!(blob instanceof Blob)) {
      throw new TypeError('Download requires a Blob.');
    }

    const nextUrl = URL.createObjectURL(blob);
    const oldUrl = activeUrl;
    activeUrl = nextUrl;

    let box = document.getElementById('downloadFallback');
    if (!box) {
      box = document.createElement('div');
      box.id = 'downloadFallback';
      box.className = 'notice';
      box.style.marginTop = '14px';
      (fallbackTarget || document.body).appendChild(box);
    } else if (fallbackTarget && !box.isConnected) {
      fallbackTarget.appendChild(box);
    }

    box.replaceChildren();

    const label = document.createElement('p');
    label.textContent = 'Your file is ready. Click the link below to download it:';
    label.style.margin = '0 0 10px';

    const link = document.createElement('a');
    link.href = nextUrl;
    link.download = filename;
    link.textContent = '↓ Download ' + filename;
    link.setAttribute('aria-label', 'Download ' + filename);
    link.style.display = 'inline-flex';
    link.style.alignItems = 'center';
    link.style.maxWidth = '100%';
    link.style.padding = '11px 15px';
    link.style.borderRadius = '9px';
    link.style.background = 'var(--ss-accent, #9dbbff)';
    link.style.color = '#10131b';
    link.style.textDecoration = 'none';
    link.style.fontWeight = '800';
    link.style.overflowWrap = 'anywhere';

    box.append(label, link);
    box.style.display = 'block';
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

    if (oldUrl) {
      window.setTimeout(() => URL.revokeObjectURL(oldUrl), 60000);
    }

    return link;
  }

  window.SSTextureDownload = { download };
})();
