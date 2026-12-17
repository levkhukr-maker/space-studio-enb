// ==UserScript==
// @name         SPACE STUDIO - Minecraft Texture Pack
// @namespace    https://space-studio-enb.vercel.app
// @version      1.0.0
// @description  Applies the Minecraft texture pack to Minefun.io
// @author       SPACE STUDIO
// @match        https://minefun.io/*
// @match        https://sandbox.minefun.io/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @connect      celestarminefun.github.io
// ==/UserScript==

(() => {
  "use strict";

  const PACK_URL = "https://celestarminefun.github.io/client/texturepacks/minecraft_by_glitchhunter/pack.txt";
  const PREFIX = "[SPACE STUDIO Textures]";
  const textureMap = new Map();
  let packReady = false;

  function loadPack() {
    GM_xmlhttpRequest({
      method: "GET",
      url: PACK_URL,
      onload(response) {
        if (response.status < 200 || response.status >= 300) {
          console.error(PREFIX, "Could not download the Minecraft pack:", response.status);
          return;
        }

        const lines = response.responseText.split(/\r?\n/);
        for (const line of lines) {
          const splitAt = line.indexOf(">");
          if (splitAt < 1) continue;

          const filename = line.slice(0, splitAt).trim();
          const dataUrl = line.slice(splitAt + 1).trim();

          if (!filename || !dataUrl.startsWith("data:image/")) continue;
          textureMap.set(filename, dataUrl);
          try {
            textureMap.set(decodeURIComponent(filename), dataUrl);
          } catch {}
        }

        packReady = true;

        // Re-check images that the game may have requested while the pack was downloading.
        document.querySelectorAll("img").forEach((image) => {
          const current = image.src;
          const replacement = replaceTextureUrl(current);
          if (replacement !== current) image.src = replacement;
        });

        console.info(PREFIX, "Minecraft pack loaded:", textureMap.size, "texture entries");
      },
      onerror(error) {
        console.error(PREFIX, "Texture pack download failed.", error);
      }
    });
  }

  function replaceTextureUrl(value) {
    if (!packReady || typeof value !== "string") return value;
    if (!/^https?:\/\//i.test(value)) return value;

    let filename;
    try {
      filename = new URL(value, location.href).pathname.split("/").pop();
      filename = decodeURIComponent(filename);
    } catch {
      return value;
    }

    return textureMap.get(filename) || value;
  }

  const imageSrc = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "src");
  if (imageSrc && imageSrc.set && imageSrc.get && imageSrc.configurable) {
    Object.defineProperty(HTMLImageElement.prototype, "src", {
      configurable: true,
      enumerable: imageSrc.enumerable,
      get() {
        return imageSrc.get.call(this);
      },
      set(value) {
        imageSrc.set.call(this, replaceTextureUrl(value));
      }
    });
  }

  const originalSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(name, value) {
    if (this instanceof HTMLImageElement && String(name).toLowerCase() === "src") {
      value = replaceTextureUrl(String(value));
    }
    return originalSetAttribute.call(this, name, value);
  };

  loadPack();
  console.info(PREFIX, "Userscript started. Waiting for texture pack...");
})();
