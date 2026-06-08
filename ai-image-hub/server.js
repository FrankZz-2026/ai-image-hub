// ============================================================
// AI Image Hub - 后端服务
// ============================================================
const express = require("express");
const multer = require("multer");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { v4: uuidv4 } = require("uuid");
const platforms = require("./platforms");

const app = express();
const PORT = process.env.PORT || 3456;

// ---- 中间件 ----
app.use(cors());
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));
app.use(express.static(path.join(__dirname, "public")));

// ---- 上传配置 ----
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, "uploads");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || ".png";
    cb(null, `${uuidv4()}${ext}`);
  },
});
const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".png", ".jpg", ".jpeg", ".webp", ".bmp"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) cb(null, true);
    else cb(new Error("仅支持 PNG/JPG/JPEG/WebP/BMP 格式"));
  },
});

// ---- 静态路由 ----

// 获取平台列表
app.get("/api/platforms", (req, res) => {
  const list = platforms.map((p) => ({
    id: p.id,
    name: p.name,
    icon: p.icon,
    description: p.description,
    website: p.website,
    signupUrl: p.signupUrl,
    apiKeyUrl: p.apiKeyUrl,
    apiDocs: p.apiDocs,
    paymentInfo: p.paymentInfo,
    pricing: p.pricing,
    supportedSizes: p.supportedSizes,
    supportsStyleRef: p.supportsStyleRef,
    supportsNegativePrompt: p.supportsNegativePrompt,
    billingUrl: p.billingUrl, qualityOptions: p.qualityOptions,
    styleOptions: p.styleOptions,
  }));
  res.json(list);
});

// 文件上传
app.post("/api/upload", upload.fields([
  { name: "mainImage", maxCount: 1 },
  { name: "styleRef", maxCount: 1 },
]), (req, res) => {
  const result = {};
  if (req.files?.mainImage) {
    result.mainImage = {
      filename: req.files.mainImage[0].filename,
      path: req.files.mainImage[0].path,
      url: `/uploads/${req.files.mainImage[0].filename}`,
    };
  }
  if (req.files?.styleRef) {
    result.styleRef = {
      filename: req.files.styleRef[0].filename,
      path: req.files.styleRef[0].path,
      url: `/uploads/${req.files.styleRef[0].filename}`,
    };
  }
  res.json({ success: true, data: result });
});

// 生成图像
app.post("/api/generate", async (req, res) => {
    const { platformId, prompt, negativePrompt, size, n, quality, style, styleStrength, model, mode } = req.body;
  const mainImagePath = req.body.mainImagePath || null;
  const styleRefPath = req.body.styleRefPath || null;
  const maskImagePath = req.body.maskImagePath || null;

  const platform = platforms.find((p) => p.id === platformId);
  if (!platform) return res.status(400).json({ error: "不支持的平台" });
  if (!prompt) return res.status(400).json({ error: "请输入描述文字" });

  const apiKey = req.headers["x-api-key"];
  if (!apiKey) return res.status(400).json({ error: "请先配置 API Key" });

  try {
        const params = {
      prompt,
      model: model || (platform.id === "bailian" ? "flux" : platform.id),
      mode: mode || "text2image",
      negativePrompt,
      size: size || "1024x1024",
      n: parseInt(n) || 1,
      quality: quality || "standard",
      style: style || "vivid",
      styleStrength: parseFloat(styleStrength) || 0.5,
      mainImagePath: mainImagePath ? path.join(__dirname, mainImagePath) : null,
      styleRefPath: styleRefPath ? path.join(__dirname, styleRefPath) : null,
      maskImagePath: maskImagePath ? path.join(__dirname, maskImagePath) : null,
    };

    const result = await platform.apiCall(apiKey, params);

    // 保存输出
    const outputDir = path.join(__dirname, "outputs");
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

    const outputUrls = [];
    if (Array.isArray(result)) {
      for (let i = 0; i < result.length; i++) {
        const item = result[i];
        if (typeof item === "string" && item.startsWith("http")) {
          // URL 结果 — 下载并保存
          try {
            const axios = require("axios");
            const imgResp = await axios.get(item, { responseType: "arraybuffer", timeout: 30000 });
            const filename = `${uuidv4()}-${i}.png`;
            fs.writeFileSync(path.join(outputDir, filename), imgResp.data);
            outputUrls.push(`/outputs/${filename}`);
          } catch {
            outputUrls.push(item); // fallback to original URL
          }
        } else if (Buffer.isBuffer(item)) {
          const filename = `${uuidv4()}-${i}.png`;
          fs.writeFileSync(path.join(outputDir, filename), item);
          outputUrls.push(`/outputs/${filename}`);
        }
      }
    } else if (result.generationId || result.taskId) {
      // 异步任务 — 返回 taskId
      return res.json({
        success: true,
        async: true,
        taskId: result.generationId || result.taskId,
        platformId,
        message: "任务已提交，请稍后在平台查看结果。Leonardo 和通义万相支持异步轮询。",
      });
    }

    res.json({ success: true, images: outputUrls });
  } catch (err) {
    console.error("Generate error:", err.message);
    res.status(500).json({ error: `生成失败: ${err.message}` });
  }
});

// 静态文件服务
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use("/outputs", express.static(path.join(__dirname, "outputs")));

// 启动
app.listen(PORT, "0.0.0.0", () => {
  console.log(`🎨 AI Image Hub 已启动`);
  console.log(`  本地访问: http://localhost:${PORT}`);
  console.log(`  平台数: ${platforms.length} 个`);
});


