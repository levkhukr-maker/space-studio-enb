(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const state = { file: null, result: null };
  const BUILTIN_MAP = {
    "minecraft:air": 0,
    "minecraft:cave_air": 0,
    "minecraft:void_air": 0,
    "minecraft:stone": 466,
    "minecraft:dirt": 2,
    "minecraft:grass_block": 1,
    "minecraft:cobblestone": 109,
    "minecraft:oak_planks": 473,
    "minecraft:sand": 417,
    "minecraft:tnt": 826,
    "minecraft:gold_block": 572,
    "legacy:1": 466,
    "legacy:2": 1,
    "legacy:3": 2,
    "legacy:4": 109,
    "legacy:5": 473,
    "legacy:12": 417,
    "legacy:41": 572,
    "legacy:46": 826
  };

  function setStatus(message, kind = "") {
    $("statusLine").textContent = message;
    $("statusLine").className = "status-line" + (kind ? " " + kind : "");
    $("topStatus").textContent = kind === "error" ? "Error" : kind === "success" ? "Converted" : message.length > 26 ? "Working" : message;
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1024 / 1024).toFixed(2) + " MB";
  }

  function selectFile(file) {
    if (!file) return;
    const ext = file.name.toLowerCase().split(".").pop();
    if (!["schem", "schematic", "litematic", "nbt", "gz"].includes(ext)) {
      setStatus("Unsupported file. Choose .schem, .schematic or .litematic.", "error");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setStatus("This file is larger than 50 MB. Split or compress the structure before importing.", "error");
      return;
    }
    state.file = file;
    state.result = null;
    $("fileRow").hidden = false;
    $("fileName").textContent = file.name;
    $("fileSize").textContent = formatBytes(file.size);
    $("dropTitle").textContent = "File ready";
    $("dropHint").textContent = "Choose another file to replace it";
    $("convertButton").disabled = false;
    $("resultCard").hidden = true;
    setStatus("File selected. Ready to convert.");
  }

  function readNbt(buffer, littleEndian = false) {
    const view = new DataView(buffer);
    let offset = 0;
    const readU8 = () => view.getUint8(offset++);
    const readI8 = () => view.getInt8(offset++);
    const readI16 = () => { const v = view.getInt16(offset, littleEndian); offset += 2; return v; };
    const readU16 = () => { const v = view.getUint16(offset, littleEndian); offset += 2; return v; };
    const readI32 = () => { const v = view.getInt32(offset, littleEndian); offset += 4; return v; };
    const readI64 = () => { const v = view.getBigInt64(offset, littleEndian); offset += 8; return v; };
    const readF32 = () => { const v = view.getFloat32(offset, littleEndian); offset += 4; return v; };
    const readF64 = () => { const v = view.getFloat64(offset, littleEndian); offset += 8; return v; };
    const readString = () => {
      const length = readU16();
      if (offset + length > view.byteLength) throw new Error("Invalid NBT string length.");
      const bytes = new Uint8Array(buffer, offset, length);
      offset += length;
      return new TextDecoder().decode(bytes);
    };
    const readPayload = (type) => {
      switch (type) {
        case 1: return readI8();
        case 2: return readI16();
        case 3: return readI32();
        case 4: return readI64();
        case 5: return readF32();
        case 6: return readF64();
        case 7: {
          const length = readI32();
          if (length < 0 || length > 100000000 || offset + length > view.byteLength) throw new Error("Invalid NBT byte array.");
          const value = new Uint8Array(buffer, offset, length);
          offset += length;
          return value;
        }
        case 8: return readString();
        case 9: {
          const childType = readU8();
          const length = readI32();
          if (length < 0 || length > 10000000) throw new Error("Invalid NBT list length.");
          const values = [];
          for (let i = 0; i < length; i++) values.push(readPayload(childType));
          return values;
        }
        case 10: {
          const value = {};
          let count = 0;
          while (true) {
            const childType = readU8();
            if (childType === 0) break;
            if (++count > 1000000) throw new Error("NBT compound is too large.");
            const name = readString();
            value[name] = readPayload(childType);
          }
          return value;
        }
        case 11: {
          const length = readI32();
          if (length < 0 || length > 10000000) throw new Error("Invalid NBT int array.");
          const value = new Int32Array(length);
          for (let i = 0; i < length; i++) value[i] = readI32();
          return value;
        }
        case 12: {
          const length = readI32();
          if (length < 0 || length > 10000000) throw new Error("Invalid NBT long array.");
          const value = new Array(length);
          for (let i = 0; i < length; i++) value[i] = readI64();
          return value;
        }
        default: throw new Error("Unknown NBT tag type: " + type);
      }
    };
    const rootType = readU8();
    if (rootType !== 10) throw new Error("The file does not contain an NBT compound.");
    const rootName = readString();
    const root = readPayload(10);
    return { name: rootName, value: root };
  }

  async function decodeFile(file) {
    let buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot decompress gzip files. Try Chrome or a newer browser.");
      const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream("gzip"));
      buffer = await new Response(stream).arrayBuffer();
      if (buffer.byteLength > 100 * 1024 * 1024) throw new Error("The decompressed schematic is larger than 100 MB.");
    }
    return buffer;
  }

  function numberValue(value) {
    return typeof value === "bigint" ? Number(value) : Number(value || 0);
  }

  function getSpongeBlocks(root) {
    const source = root.value || root;
    const data = source.Schematic || source;
    const width = numberValue(data.Width);
    const height = numberValue(data.Height);
    const length = numberValue(data.Length);
    const volume = width * height * length;
    if (volume > 5000000) throw new Error("This schematic volume is too large to process in the browser.");
    const palette = data.Palette || data.Blocks?.Palette;
    const packed = data.BlockData || data.Blocks?.Data;
    if (!width || !height || !length || !palette || !packed) return null;
    const paletteEntries = Object.entries(palette).map(([name, id]) => [Number(id), normalizeName(name)]);
    const byIndex = new Map(paletteEntries);
    const bytes = packed instanceof Uint8Array ? packed : new Uint8Array(packed);
    const blocks = [];
    let offset = 0;
    let index = 0;
    while (offset < bytes.length && index < width * height * length) {
      let value = 0;
      let shift = 0;
      let byte;
      do {
        if (offset >= bytes.length || shift > 28) throw new Error("Invalid Sponge block palette data.");
        byte = bytes[offset++];
        value |= (byte & 0x7f) << shift;
        shift += 7;
      } while (byte & 0x80);
      const name = byIndex.get(value);
      const x = index % width;
      const z = Math.floor(index / width) % length;
      const y = Math.floor(index / (width * length));
      if (name !== "minecraft:air" && name !== "minecraft:cave_air" && name !== "minecraft:void_air") {
        blocks.push({ x, y, z, name: name || "unknown:palette_" + value });
      }
      index++;
    }
    if (index !== width * height * length) throw new Error("The schematic block data is incomplete.");
    return { width, height, length, blocks, format: "Sponge schematic" };
  }

  function getLegacyBlocks(root) {
    const source = root.value || root;
    const data = source.Schematic || source;
    const width = numberValue(data.Width), height = numberValue(data.Height), length = numberValue(data.Length);
    const volume = width * height * length;
    if (volume > 5000000) throw new Error("This schematic volume is too large to process in the browser.");
    const ids = data.Blocks;
    if (!width || !height || !length || !(ids instanceof Uint8Array)) return null;
    if (ids.length < width * height * length) throw new Error("The legacy schematic block array is incomplete.");
    const blocks = [];
    for (let i = 0; i < width * height * length; i++) {
      const id = ids[i];
      if (!id) continue;
      const x = i % width;
      const z = Math.floor(i / width) % length;
      const y = Math.floor(i / (width * length));
      blocks.push({ x, y, z, name: "legacy:" + id });
    }
    return { width, height, length, blocks, format: "Legacy schematic" };
  }

  function getLitematicBlocks(root) {
    const data = root.value || root;
    const regions = data.Regions;
    if (!regions || typeof regions !== "object") return null;
    const blocks = [];
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (const [regionName, region] of Object.entries(regions)) {
      const pos = region.Position || {};
      const size = region.Size || {};
      const sx = Math.abs(numberValue(size.x)), sy = Math.abs(numberValue(size.y)), sz = Math.abs(numberValue(size.z));
      const px = numberValue(pos.x), py = numberValue(pos.y), pz = numberValue(pos.z);
      if (!sx || !sy || !sz) continue;
      const palette = region.BlockStatePalette || [];
      const states = region.BlockStates || [];
      if (!palette.length || !states.length) continue;
      const names = palette.map(entry => normalizeName(entry.Name || "unknown:block"));
      const bits = Math.max(2, Math.ceil(Math.log2(names.length)));
      const mask = (1n << BigInt(bits)) - 1n;
      const perLong = Math.floor(64 / bits);
      const total = sx * sy * sz;
      if (total > 5000000 || blocks.length + total > 5000000) throw new Error("This Litematic structure is too large to process in the browser.");
      const startX = px + (numberValue(size.x) < 0 ? -sx + 1 : 0);
      const startY = py + (numberValue(size.y) < 0 ? -sy + 1 : 0);
      const startZ = pz + (numberValue(size.z) < 0 ? -sz + 1 : 0);
      minX = Math.min(minX, startX); minY = Math.min(minY, startY); minZ = Math.min(minZ, startZ);
      maxX = Math.max(maxX, startX + sx - 1); maxY = Math.max(maxY, startY + sy - 1); maxZ = Math.max(maxZ, startZ + sz - 1);

      for (let i = 0; i < total; i++) {
        const word = states[Math.floor(i / perLong)];
        if (word === undefined) throw new Error("Litematic block-state data is incomplete in region " + regionName + ".");
        const unsigned = BigInt.asUintN(64, BigInt(word));
        const paletteIndex = Number((unsigned >> BigInt((i % perLong) * bits)) & mask);
        const name = names[paletteIndex];
        if (!name || name === "minecraft:air" || name === "minecraft:cave_air" || name === "minecraft:void_air") continue;
        const lx = i % sx;
        const lz = Math.floor(i / sx) % sz;
        const ly = Math.floor(i / (sx * sz));
        const wx = px + (numberValue(size.x) < 0 ? -lx : lx);
        const wy = py + (numberValue(size.y) < 0 ? -ly : ly);
        const wz = pz + (numberValue(size.z) < 0 ? -lz : lz);
        blocks.push({ x: wx, y: wy, z: wz, name });
      }
    }
    if (!blocks.length || !Number.isFinite(minX)) throw new Error("No blocks were found in this Litematic file.");
    for (const block of blocks) {
      block.x -= minX; block.y -= minY; block.z -= minZ;
    }
    return { width: maxX - minX + 1, height: maxY - minY + 1, length: maxZ - minZ + 1, blocks, format: "Litematica" };
  }

  function normalizeName(name) {
    return String(name).replace(/^minecraft:/, "minecraft:").split("[")[0].toLowerCase();
  }

  function parseStructure(root, fileName) {
    const litematic = getLitematicBlocks(root);
    if (litematic) return litematic;
    const sponge = getSpongeBlocks(root);
    if (sponge) return sponge;
    const legacy = getLegacyBlocks(root);
    if (legacy) return legacy;
    throw new Error("Unrecognized schematic format. Supported: Sponge .schem, legacy .schematic and Litematica .litematic.");
  }

  function getCustomMap() {
    const raw = $("customMappings").value.trim();
    if (!raw) return {};
    let parsed;
    try { parsed = JSON.parse(raw); }
    catch { throw new Error("Custom block mapping must be valid JSON."); }
    if (!parsed || Array.isArray(parsed) || typeof parsed !== "object") throw new Error("Custom block mapping must be a JSON object.");
    const clean = {};
    for (const [name, id] of Object.entries(parsed)) {
      if (!Number.isInteger(Number(id)) || Number(id) < 0) throw new Error("Invalid Minefun block ID for " + name + ".");
      clean[normalizeName(name)] = Number(id);
    }
    return clean;
  }

  function makeRuns(blocks, map, origin) {
    const rows = new Map();
    const unmapped = new Map();
    let mapped = 0;
    for (const block of blocks) {
      const id = map[block.name];
      if (!Number.isInteger(id)) {
        unmapped.set(block.name, (unmapped.get(block.name) || 0) + 1);
        continue;
      }
      mapped++;
      const y = block.y + origin.y;
      const z = block.z + origin.z;
      const x = block.x + origin.x;
      if (![x,y,z].every(Number.isSafeInteger) || Math.max(Math.abs(x),Math.abs(y),Math.abs(z)) > 30000) {
        throw new Error("The selected origin places blocks outside Minefun's ±30000 coordinate limit.");
      }
      const key = y + "," + z;
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push({ x, id });
    }
    const runs = [];
    for (const [key, row] of rows) {
      const [y,z] = key.split(",").map(Number);
      row.sort((a,b) => a.x - b.x);
      let start = null, previous = null, currentId = null;
      for (const item of row) {
        if (start !== null && item.x === previous + 1 && item.id === currentId) {
          previous = item.x;
          continue;
        }
        if (start !== null) runs.push([start, y, z, previous, currentId]);
        start = item.x; previous = item.x; currentId = item.id;
      }
      if (start !== null) runs.push([start, y, z, previous, currentId]);
    }
    return { runs, mapped, unmapped };
  }

  function generateCode(result, batchSize, origin) {
    const payload = JSON.stringify(result.runs);
    return `// SPACE STUDIO — Minefun.io Building Import
// Source format: ${result.format}
// Dimensions: ${result.width} × ${result.height} × ${result.length}
// Mapped blocks: ${result.mapped}
// Unmapped blocks are skipped. Add their IDs in SPACE STUDIO and convert again.
// Block orientation, block entities and container contents are not transferred.

const BUILD_RUNS = ${payload};
const BLOCKS_PER_TICK = ${batchSize};
let runIndex = 0;
let runX = BUILD_RUNS.length ? BUILD_RUNS[0][0] : 0;
let buildComplete = BUILD_RUNS.length === 0;

api.log("SPACE STUDIO: importing ${result.format} building...");
api.log("Runs: " + BUILD_RUNS.length + " | Blocks: ${result.mapped}");

api.on("tick", () => {
  if (buildComplete) return;
  let placed = 0;
  while (runIndex < BUILD_RUNS.length && placed < BLOCKS_PER_TICK) {
    const run = BUILD_RUNS[runIndex];
    api.setBlock(runX, run[1], run[2], run[4]);
    runX++;
    placed++;
    if (runX > run[3]) {
      runIndex++;
      if (runIndex < BUILD_RUNS.length) runX = BUILD_RUNS[runIndex][0];
    }
  }

  if (runIndex >= BUILD_RUNS.length) {
    buildComplete = true;
    api.log("SPACE STUDIO: building import complete.");
  }
});

`;
  }

  async function convert() {
    if (!state.file) return;
    $("convertButton").disabled = true;
    $("convertButton").textContent = "Reading schematic…";
    $("resultCard").hidden = true;
    try {
      setStatus("Reading file and decompressing data…");
      const buffer = await decodeFile(state.file);
      setStatus("Parsing schematic structure…");
      let parsed;
      try { parsed = parseStructure(readNbt(buffer, false), state.file.name); }
      catch (bigEndianError) {
        try { parsed = parseStructure(readNbt(buffer, true), state.file.name); }
        catch { throw bigEndianError; }
      }
      if (parsed.blocks.length > 100000) throw new Error("This structure contains more than 100,000 non-air blocks. Split it into smaller schematics first.");
      const custom = getCustomMap();
      const map = { ...BUILTIN_MAP, ...custom };
      const origin = { x: Number($("originX").value), y: Number($("originY").value), z: Number($("originZ").value) };
      if (![origin.x,origin.y,origin.z].every(Number.isFinite)) throw new Error("Origin coordinates must be valid numbers.");
      const converted = makeRuns(parsed.blocks, map, origin);
      const batchSize = Math.max(100, Math.min(4000, Math.floor(Number($("batchSize").value) || 1200)));
      const code = generateCode({ ...parsed, ...converted }, batchSize, origin);
      if (code.length > 245000) throw new Error("Generated code is too large for Minefun's 256 KB script limit. Reduce the structure size or split it into smaller files.");
      state.result = { code, parsed, ...converted };
      $("dimensions").textContent = parsed.width + " × " + parsed.height + " × " + parsed.length;
      $("blockCount").textContent = parsed.blocks.length.toLocaleString();
      $("mappedCount").textContent = converted.mapped.toLocaleString();
      $("unmappedCount").textContent = converted.unmapped.size.toLocaleString();
      $("codeSize").textContent = formatBytes(new Blob([code]).size);
      $("codeOutput").value = code;
      const warnings = [];
      warnings.push("Block orientation, block entities and container contents are not transferred by this converter.");
      if (converted.unmapped.size) {
        const names = Array.from(converted.unmapped.entries()).sort((a,b)=>b[1]-a[1]).slice(0,30).map(([name,count]) => "• " + name + " — " + count + " blocks");
        warnings.push("Some blocks have no Minefun ID and were skipped. Add the correct numeric IDs in Custom block ID mapping, then convert again:\n" + names.join("\n"));
      }
      if (!converted.mapped) warnings.push("No blocks could be mapped. Add custom numeric IDs before using the generated code.");
      $("warningBox").hidden = warnings.length === 0;
      $("warningBox").textContent = warnings.join("\n\n");
      $("resultCard").hidden = false;
      setStatus("Conversion complete. Review the unmapped blocks before using the script.", "success");
      $("resultCard").scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      console.error(error);
      setStatus(error.message || "Could not convert this file.", "error");
    } finally {
      $("convertButton").disabled = !state.file;
      $("convertButton").innerHTML = "<span>↗</span> Convert to Minefun code";
    }
  }

  async function copyCode() {
    const code = $("codeOutput").value;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      $("copyButton").textContent = "Copied!";
      setTimeout(() => $("copyButton").textContent = "Copy code", 1600);
    } catch {
      $("codeOutput").focus();
      $("codeOutput").select();
      setStatus("Clipboard access was blocked. The code is selected — press Ctrl+C.", "error");
    }
  }

  function downloadCode() {
    if (!state.result) return;
    const blob = new Blob([state.result.code], { type: "text/javascript;charset=utf-8" });
    const filename = (state.file?.name || "building").replace(/\.(schem|schematic|litematic|nbt|gz)$/i, "") + "-minefun.js";
    const target = $("resultCard");

    if (window.SSTextureDownload && typeof window.SSTextureDownload.download === "function") {
      window.SSTextureDownload.download(blob, filename, target);
      return;
    }

    let box = $("downloadFallback");
    if (!box) {
      box = document.createElement("div");
      box.id = "downloadFallback";
      box.className = "result-note";
      target.appendChild(box);
    }
    box.replaceChildren();
    const label = document.createElement("p");
    label.textContent = "Your file is ready. Click the link below to download it:";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.textContent = "↓ Download " + filename;
    link.style.display = "inline-block";
    link.style.marginTop = "8px";
    link.style.color = "var(--ss-accent)";
    link.style.fontWeight = "700";
    box.append(label, link);
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  $("fileInput").addEventListener("change", event => selectFile(event.target.files[0]));
  $("convertButton").addEventListener("click", convert);
  $("copyButton").addEventListener("click", copyCode);
  $("downloadCode").addEventListener("click", downloadCode);
  $("removeFile").addEventListener("click", () => {
    state.file = null; state.result = null; $("fileInput").value = "";
    $("fileRow").hidden = true; $("resultCard").hidden = true; $("convertButton").disabled = true;
    $("dropTitle").textContent = "Drop your building file here";
    $("dropHint").textContent = "or click to browse your device";
    setStatus("No file selected. Your file is processed in this browser and is not uploaded.");
    $("topStatus").textContent = "Ready";
  });

  const dropZone = $("dropZone");
  ["dragenter","dragover"].forEach(name => dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.add("dragover"); }));
  ["dragleave","drop"].forEach(name => dropZone.addEventListener(name, event => { event.preventDefault(); dropZone.classList.remove("dragover"); }));
  dropZone.addEventListener("drop", event => selectFile(event.dataTransfer.files[0]));
})();