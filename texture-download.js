/* SPACE STUDIO — reliable file downloads
 * Creates a visible fallback link as well as attempting an automatic download.
 */
(() => {
  'use strict';

  let activeUrl = null;

  function download(blob, filename, fallbackTarget) {
    if (!(blob instanceof Blob)) {
      throw new TypeError('Download requires a Blob.');
    }

    if (activeUrl) {
      URL.revokeObjectURL(activeUrl);
      activeUrl = null;
    }

    activeUrl = URL.createObjectURL(blob);

    let box = document.getElementById('downloadFallback');
    if (!box) {
      box = document.createElement('div');
      box.id = 'downloadFallback';
      box.className = 'notice';
      box.style.marginTop = '14px';
      (fallbackTarget || document.body).appendChild(box);
    }

    box.replaceChildren();

    const label = document.createElement('p');
    label.textContent = 'If the download did not start automatically, use this link:';
    label.style.margin = '0 0 8px';

    const link = document.createElement('a');
    link.href = activeUrl;
    link.download = filename;
    link.textContent = 'Download ' + filename;
    link.style.color = '#bcd3ff';
    link.style.textDecoration = 'underline';
    link.style.fontWeight = '700';
    link.style.overflowWrap = 'anywhere';

    box.append(label, link);
    box.style.display = 'block';

    const autoLink = document.createElement('a');
    autoLink.href = activeUrl;
    autoLink.download = filename;
    autoLink.style.position = 'fixed';
    autoLink.style.left = '-9999px';
    document.body.appendChild(autoLink);
    autoLink.click();
    setTimeout(() => autoLink.remove(), 1000);
  }

  window.SSTextureDownload = { download };
})();
