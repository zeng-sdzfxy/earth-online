import { createHash } from "node:crypto";
import { DomainError } from "../domain/error.ts";
import type { BugAttachmentInput } from "../../src/bug-tickets/contracts.ts";
export const attachmentLimits = {
  maxTickets: 50,
  maxVersions: 20,
  maxFileBytes: 262144,
  maxTotalBytes: 524288,
  maxOwnerBytes: 8388608,
} as const;
export function rejectSecrets(text: string) {
  if (
    /bearer\s+[a-z0-9._~+\/-]{8,}|(?:api[_ -]?key|token|password|passwd|secret|authorization|密码|密钥)\s*[:=：]\s*(?!\[已脱敏\]|\[REDACTED\]|<redacted>|[*xX•]{3,})[^\s]{3,}|-----BEGIN [^-]*(?:PRIVATE KEY|CERTIFICATE)-----|"(?:password_hash|token_hash|answers_json|assessment_json|system_messages|memory_items|personality_assessments)"\s*:/i.test(
      text,
    )
  )
    throw new DomainError(
      "内容疑似包含凭证或完整私档，请先在本地脱敏后重新检查；未保存",
    );
}
function crc32(bytes: Buffer) {
  let n = 0xffffffff;
  for (const b of bytes) {
    n ^= b;
    for (let j = 0; j < 8; j++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  }
  return (n ^ 0xffffffff) >>> 0;
}
function validatePng(data: Buffer) {
  if (
    data.length < 45 ||
    !data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    throw new DomainError("截图须为PNG原始文件");
  let pos = 8,
    header = false,
    image = false,
    ended = false;
  while (pos < data.length) {
    if (pos + 12 > data.length) throw new DomainError("PNG结构不完整");
    const size = data.readUInt32BE(pos),
      end = pos + 12 + size;
    if (end > data.length) throw new DomainError("PNG块长度无效");
    const kind = data.toString("ascii", pos + 4, pos + 8);
    if (
      !/^[a-zA-Z]{4}$/.test(kind) ||
      crc32(data.subarray(pos + 4, pos + 8 + size)) !==
        data.readUInt32BE(pos + 8 + size)
    )
      throw new DomainError("PNG完整性校验失败");
    if (!header) {
      if (kind !== "IHDR" || size !== 13) throw new DomainError("PNG头部无效");
      const width = data.readUInt32BE(pos + 8),
        height = data.readUInt32BE(pos + 12),
        depth = data[pos + 16],
        color = data[pos + 17];
      if (
        !width ||
        !height ||
        width > 4096 ||
        height > 4096 ||
        width * height > 8388608 ||
        !(
          {
            0: [1, 2, 4, 8, 16],
            2: [8, 16],
            3: [1, 2, 4, 8],
            4: [8, 16],
            6: [8, 16],
          } as Record<number, number[]>
        )[color]?.includes(depth) ||
        data[pos + 18] !== 0 ||
        data[pos + 19] !== 0 ||
        data[pos + 20] > 1
      )
        throw new DomainError("PNG尺寸或头部格式超出支持范围");
      header = true;
    } else if (kind === "IHDR") throw new DomainError("PNG头部重复");
    if (kind === "IDAT") image = true;
    if (kind === "IEND") {
      if (size !== 0 || end !== data.length || !image)
        throw new DomainError("PNG结尾或图像数据无效");
      ended = true;
    }
    if (
      kind[0] === kind[0].toUpperCase() &&
      !["IHDR", "PLTE", "IDAT", "IEND"].includes(kind)
    )
      throw new DomainError("PNG含不支持的关键块");
    pos = end;
  }
  if (!header || !image || !ended) throw new DomainError("PNG结构不完整");
}
export function validateAttachment(file: BugAttachmentInput) {
  rejectSecrets(file.name);
  if (
    !file.name ||
    file.name.length > 100 ||
    /[\x00-\x1f\x7f\\/:]/.test(file.name) ||
    file.name === "." ||
    file.name === ".."
  )
    throw new DomainError("附件名称只能是文件名，不能含路径或控制符");
  if (
    !file.base64 ||
    file.base64.length > 349528 ||
    !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(
      file.base64,
    )
  )
    throw new DomainError("附件base64格式或大小无效");
  const data = Buffer.from(file.base64, "base64");
  if (
    data.toString("base64") !== file.base64 ||
    !data.length ||
    data.length > attachmentLimits.maxFileBytes
  )
    throw new DomainError("附件须为非空且每个不超过256KiB");
  if (file.mediaType === "image/png") {
    if (!/\.png$/i.test(file.name))
      throw new DomainError("PNG截图须使用.png名称");
    validatePng(data);
  } else if (file.mediaType === "text/plain") {
    if (!/\.(txt|log)$/i.test(file.name))
      throw new DomainError("文本附件须使用.txt或.log名称");
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
      throw new DomainError("文本附件须为UTF-8编码");
    }
    if (/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))
      throw new DomainError("文本附件含二进制控制字符");
    rejectSecrets(text);
  } else throw new DomainError("仅支持PNG截图和UTF-8文本附件");
  return {
    ...file,
    byteLength: data.length,
    sha256: createHash("sha256").update(data).digest("hex"),
  };
}
