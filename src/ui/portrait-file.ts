export function portraitFileError(file: {
  type: string;
  size: number;
}): string | null {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    return "请选择 JPG、PNG 或 WebP 照片。";
  if (!file.size || file.size > 8 * 1024 * 1024)
    return "照片不能为空，大小不能超过 8 MB。";
  return null;
}
