// Isolates the new audio path from unrelated native window-manager assertions.
module.exports = async function audioNativeSmoke(ctx) {
  const checks = [];
  await ctx.win.webContents.executeJavaScript(
    `new Promise((resolve,reject)=>{const started=Date.now();const t=setInterval(()=>{if(document.querySelector('.character')?.dataset.ready==='true'){clearInterval(t);resolve();}else if(Date.now()-started>5000){clearInterval(t);reject(Error('Renderer not ready'));}},30);})`,
  );
  await require("./online-speech-smoke.cjs")(ctx, (name, fn) => {
    fn();
    checks.push(name);
  });
  const fs = require("node:fs"),
    path = require("node:path");
  fs.writeFileSync(
    path.join(ctx.stateDir, "online-audio-character.png"),
    (await ctx.win.capturePage()).toPNG(),
  );
  if (
    ctx.replyWindow?.window &&
    !ctx.replyWindow.window.isDestroyed() &&
    ctx.replyWindow.window.isVisible()
  )
    fs.writeFileSync(
      path.join(ctx.stateDir, "online-audio-projection.png"),
      (await ctx.replyWindow.window.capturePage()).toPNG(),
    );
  console.log(
    JSON.stringify({
      nativeAudio: true,
      syntheticSilentPCM: true,
      realTtsCalls: 0,
      passed: checks.length,
      checks,
    }),
  );
  ctx.app.quit();
};
