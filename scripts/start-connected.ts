import { BailianClient } from '../server/system/bailian.ts';
const client=new BailianClient();
console.log('Ready for temporary API Key on stdin (input is not echoed or saved).');
if(process.stdin.isTTY)process.stdin.setRawMode(true);
const key=await new Promise<string>((resolve,reject)=>{
  let buffer='';
  const listener=(chunk:Buffer)=>{buffer+=chunk.toString();if(buffer.includes('\u0003')){reject(new Error('Cancelled'));return;}if(/[\r\n]/.test(buffer)){process.stdin.off('data',listener);resolve(buffer.trim());}};
  process.stdin.on('data',listener);process.stdin.resume();
});
const region='beijing';
console.log('Checking only the user-authorized Beijing endpoint: deepseek-v4.1-flash');
try{if(!process.argv.includes('--reuse-verified-session'))await client.configure(key,region,'deepseek-v4.1-flash');}
catch(error){if(process.stdin.isTTY)process.stdin.setRawMode(false);console.error((error as Error).message);process.exit(1);}
process.env.DASHSCOPE_API_KEY=key;process.env.BAILIAN_REGION=region;process.env.BAILIAN_MODEL='deepseek-v4.1-flash';process.env.BAILIAN_KEY_SOURCE='session';
console.log('Verified connection: beijing, deepseek-v4.1-flash');
if(process.stdin.isTTY)process.stdin.setRawMode(false);
process.stdin.pause();
await import('../server/index.ts');
