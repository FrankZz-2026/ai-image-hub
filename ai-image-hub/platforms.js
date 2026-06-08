const platforms = [{
  id: "bailian",
  name: "阿里云百炼",
  icon: "☁️",
  description: "上传 SU 截图 + 参考图 + 文字要求 → 生成效果图",
  signupUrl: "https://bailian.console.aliyun.com/#/model-market",
  apiKeyUrl: "https://bailian.console.aliyun.com/?apiKey=1#/api-key",
  billingUrl: "https://bailian.console.aliyun.com/#/expense",
  apiDocs: "https://help.aliyun.com/zh/model-studio/getting-started/",
  paymentInfo: "按量计费，需先在模型广场开通 wanx-v1",
  pricing: "按量计费，通义万相约 0.02~0.08 元/张",
  apiCall: async function (apiKey, params) {
    const axios = require("axios");
    const fs = require("fs");

    // 读取主图（SU截图）为 base64
    let imageBase64 = null;
    if (params.mainImagePath) {
      imageBase64 = fs.readFileSync(params.mainImagePath, { encoding: "base64" });
    }

    // 构建请求
    const payload = {
      model: "wanx-v1",
      input: { prompt: params.prompt || "" },
      parameters: {
        size: (params.size || "1024x1024").replace("x", "*"),
        n: params.n || 1,
      },
    };
    if (imageBase64) payload.input.image = imageBase64;

    // 提交异步任务
    const submitResp = await axios.post(
      "https://dashscope.aliyuncs.com/api/v1/services/aigc/text2image/image-synthesis",
      payload,
      {
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "X-DashScope-Async": "enable" },
        timeout: 30000,
      }
    );

    const taskId = submitResp.data?.output?.task_id;
    if (!taskId) throw new Error("提交失败：" + JSON.stringify(submitResp.data));

    // 轮询结果
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 2000));
      const pollResp = await axios.get(`https://dashscope.aliyuncs.com/api/v1/tasks/${taskId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 10000,
      });
      const status = pollResp.data?.output?.task_status;
      if (status === "SUCCEEDED") {
        const results = pollResp.data?.output?.results;
        if (results) return results.map(r => r.url);
        throw new Error("生成成功但未获取到图片");
      }
      if (status === "FAILED") throw new Error("生成失败：" + (pollResp.data?.output?.message || ""));
    }
    throw new Error("生成超时，请稍后重试");
  },
}];
module.exports = platforms;
