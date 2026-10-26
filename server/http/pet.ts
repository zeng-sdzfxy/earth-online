import type express from "express";
import type { Store } from "../store.ts";
import { DomainError } from "../domain/error.ts";
const page = (body: string, title = "连接今日任务") =>
  `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>连接白龙桌宠</title><link rel="stylesheet" href="/pet-connect.css"></head><body><main><h1>${title}</h1>${body}</main></body></html>`;
export function registerPetConnect(app: express.Express) {
  app.use(
    [
      "/pet-connect",
      "/pet-connected",
      "/pet-connect.js",
      "/pet-connect.css",
      "/pet-chat-connect",
      "/pet-chat-connected",
      "/pet-speech-connect",
      "/pet-speech-connected",
    ],
    (_req, res, next) => {
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      );
      next();
    },
  );
  app.get("/pet-connect", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page(
          `<p>仅将今日未完成任务用于桌宠语音和气泡提醒，不读取聊天、记忆或账本。若另行连接千雪在线语音，当前提醒文字会按该语音授权交给阿里云合成；没有语音连接时不上传。</p><p>使用现有账号密码，无需重新注册。退出桌宠后需重新连接。</p><form id="connect"><label>原账号密码 <input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><button type="submit">登录并连接今日任务</button></form><p id="result" role="status"></p><script src="/pet-connect.js"></script>`,
        ),
      ),
  );
  app.get("/pet-speech-connect", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page(
          `<p>千雪在线女声；温柔活泼为目标，实际效果以试听为准。仅将当前需要朗读的文字（回答前240字、任务提示、问候）交给阿里云合成，语音按量计费，费用暂未并入原AI用量统计；不批量读取历史或长期记忆。</p><p>语音连接独立于聊天与任务；连接不会自动合成。可随时关闭、停止朗读或断开。</p><form id="connect" data-next="/pet-speech-connected"><label>原账号密码 <input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><button type="submit">登录并连接千雪语音</button></form><p id="result" role="status"></p><script src="/pet-connect.js"></script>`,
          "连接千雪在线语音",
        ),
      ),
  );
  app.get("/pet-speech-connected", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page(
          "<p>登录成功，正在核对千雪语音，此窗口随后自动关闭。</p>",
          "连接千雪在线语音",
        ),
      ),
  );
  app.get("/pet-chat-connect", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page(
          `<p>连接白龙AI对话。发送时，本次输入及你单次选择的白龙对话上下文会交给当前AI；聊天保存在主系统，不读取其他聊天、长期记忆、任务或账本。</p><p>使用原账号密码，不重新注册；此连接独立于今日任务提醒。登录不会自动发送AI。</p><form id="connect" data-next="/pet-chat-connected"><label>原账号密码 <input name="password" type="password" autocomplete="current-password" required maxlength="128"></label><button type="submit">登录并连接白龙对话</button></form><p id="result" role="status"></p><script src="/pet-connect.js"></script>`,
          "连接白龙对话",
        ),
      ),
  );
  app.get("/pet-chat-connected", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page(
          "<p>登录成功，正在连接白龙对话，此窗口随后自动关闭。</p>",
          "连接白龙对话",
        ),
      ),
  );
  app.get("/pet-connect.css", (_req, res) =>
    res
      .type("css")
      .send(
        `:root{color-scheme:dark;font-family:'Microsoft YaHei UI',sans-serif;color:#eee7fa;background:#181622}body{margin:0;padding:30px 20px}main{max-width:430px;margin:auto;padding:24px;border:1px solid #76618e;border-radius:16px;background:#282137}h1{font-size:24px;margin-top:0}p{font-size:14px;line-height:1.8;color:#cfc2dc}label{display:block;font-size:14px}input,button{font:inherit;border-radius:8px;border:1px solid #8b73a7;padding:12px;box-sizing:border-box;width:100%;margin-top:10px}input{background:#17121f;color:#fff}button{background:#d9c4f1;color:#292035;font-weight:600;cursor:pointer}button:disabled{opacity:.6}`,
      ),
  );
  app.get("/pet-connected", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("html")
      .send(
        page("<p>登录成功，桌宠正在核对任务连接。此窗口随后自动关闭。</p>"),
      ),
  );
  app.get("/pet-connect.js", (_req, res) =>
    res
      .setHeader("Cache-Control", "no-store")
      .type("application/javascript")
      .send(
        `document.querySelector('#connect').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,button=form.querySelector('button'),result=document.querySelector('#result');button.disabled=true;result.textContent='正在连接…';try{const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:form.elements.password.value})});if(!response.ok){result.textContent=response.status===401?'密码不正确，请使用原账号密码。':'暂时无法登录，请稍后重试。';return;}form.elements.password.value='';location.replace(form.dataset.next==='/pet-chat-connected'?'/pet-chat-connected':form.dataset.next==='/pet-speech-connected'?'/pet-speech-connected':'/pet-connected');}catch{result.textContent='主系统连接失败，请稍后重试。';}finally{button.disabled=false;}});`,
      ),
  );
}
export function registerPetTasks(
  app: express.Express,
  store: Pick<Store, "petTasks">,
  publicOrigin?: string,
) {
  app.get("/api/pet/tasks/today", (req, res) => {
    if (Object.keys(req.query).length)
      throw new DomainError("桌宠只支持今日任务，不接受范围或身份参数", 400);
    const expected = publicOrigin ?? `http://${req.headers.host}`;
    if (
      (req.headers.origin && req.headers.origin !== expected) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      throw new DomainError("不允许跨站请求", 403);
    res.json(store.petTasks(res.locals.userId));
  });
}
