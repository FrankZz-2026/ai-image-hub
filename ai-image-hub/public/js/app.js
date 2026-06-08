// ==== AI 效果图生成 ====
let uploadedMain = null;
let uploadedRef = null;

document.addEventListener("DOMContentLoaded", () => {
  setupUploads();
  const saved = localStorage.getItem("bailian_api_key");
  if (saved) document.getElementById("apiKeyInput").value = saved;
  document.getElementById("apiKeyInput").addEventListener("input", () => {
    localStorage.setItem("bailian_api_key", document.getElementById("apiKeyInput").value);
  });
});

// ==== 上传 ====
function setupUploads() {
  setupOne("mainZone", "mainInput", "mainImage", (d) => { uploadedMain = d; showPreview("main", d); });
  setupOne("refZone", "refInput", "styleRef", (d) => { uploadedRef = d; showPreview("ref", d); });
}

function setupOne(zoneId, inputId, field, cb) {
  const zone = document.getElementById(zoneId);
  const input = document.getElementById(inputId);
  if (!zone || !input) return;
  zone.addEventListener("click", () => input.click());
  input.addEventListener("change", () => { if (input.files[0]) doUpload(input.files[0], field, cb); });
  zone.addEventListener("dragover", e => { e.preventDefault(); zone.classList.add("dragover"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragover"));
  zone.addEventListener("drop", e => {
    e.preventDefault(); zone.classList.remove("dragover");
    if (e.dataTransfer.files[0]) doUpload(e.dataTransfer.files[0], field, cb);
  });
}

async function doUpload(file, field, cb) {
  const fd = new FormData();
  fd.append(field, file);
  try {
    const resp = await fetch("/api/upload", { method: "POST", body: fd });
    const result = await resp.json();
    if (!result.success || !result.data[field]) throw new Error(result.error || "失败");
    cb(result.data[field]);
  } catch (err) {
    showToast("上传失败: " + err.message, "error");
  }
}

function showPreview(type, data) {
  const prefix = type === "ref" ? "ref" : "main";
  document.getElementById(prefix + "Placeholder").style.display = "none";
  document.getElementById(prefix + "Preview").style.display = "flex";
  document.getElementById(prefix + "PreviewImg").src = data.url;
}

function removeImage(type) {
  if (type === "main") { uploadedMain = null; document.getElementById("mainInput").value = "";
    document.getElementById("mainPreview").style.display = "none"; document.getElementById("mainPlaceholder").style.display = "block"; }
  else { uploadedRef = null; document.getElementById("refInput").value = "";
    document.getElementById("refPreview").style.display = "none"; document.getElementById("refPlaceholder").style.display = "block"; }
}

// ==== 生成 ====
async function generate() {
  const prompt = document.getElementById("promptInput").value.trim();
  const apiKey = document.getElementById("apiKeyInput").value.trim();
  if (!apiKey) { showToast("请输入 API Key", "error"); return; }

  document.getElementById("loading").style.display = "block";
  document.getElementById("generateBtn").disabled = true;
  document.getElementById("loadingText").textContent = "正在通过阿里云百炼生成效果图...";

  try {
    const body = {
      platformId: "bailian",
      model: "wanx-v1",
      mode: "text2image",
      prompt: prompt || "生成高质量建筑效果图",
      size: document.getElementById("sizeSelect")?.value || "1024x1024",
      n: document.getElementById("countSelect")?.value || "1",
    };
    if (uploadedMain) body.mainImagePath = "/uploads/" + uploadedMain.filename;

    const resp = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
      body: JSON.stringify(body),
    });
    const result = await resp.json();
    if (!resp.ok) throw new Error(result.error || "生成失败");

    document.getElementById("loading").style.display = "none";
    if (result.images?.length > 0) {
      displayResults(result.images);
      showToast("成功生成效果图！", "success");
    } else if (result.message) {
      showToast(result.message, "info");
    } else {
      showToast("生成完成但未返回图片", "warning");
    }
  } catch (err) {
    document.getElementById("loading").style.display = "none";
    showToast("生成失败: " + err.message, "error");
  } finally {
    document.getElementById("generateBtn").disabled = false;
  }
}

// ==== 结果 ====
function displayResults(images) {
  const section = document.getElementById("resultsSection");
  const grid = document.getElementById("resultsGrid");
  section.style.display = "block";
  grid.innerHTML = images.map((img, i) =>
    `<div class="result-card"><img src="${img}" alt="效果图 ${i+1}" loading="lazy">
      <div class="result-actions">
        <button onclick="downloadImg('${img}')">下载</button>
        <button onclick="copyImg('${img}')">复制</button>
      </div></div>`
  ).join("");
  section.scrollIntoView({ behavior: "smooth" });
}

function downloadImg(url) { const a = document.createElement("a"); a.href = url; a.download = url.split("/").pop() || "output.png"; a.click(); }
async function copyImg(url) {
  try { const resp = await fetch(url); const blob = await resp.blob(); await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]); showToast("已复制", "success"); }
  catch { window.open(url, "_blank"); }
}

// ==== Toast ====
function showToast(msg, type) {
  const old = document.querySelector(".toast"); if (old) old.remove();
  const t = document.createElement("div");
  t.className = "toast toast-" + (type || "info");
  t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}
