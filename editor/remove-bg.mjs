// 抠图脚本 — 去除图片背景，输出透明 PNG
// 用法: node remove-bg.mjs
// 拖入图片到 public/assets/，运行脚本，抠完输出到 public/assets/out/

import { removeBackground } from '@imgly/background-removal';
import { readdir, readFile, writeFile, mkdir } from 'fs/promises';
import { join, extname, basename } from 'path';
import { existsSync } from 'fs';

const IN_DIR = join(import.meta.dirname, 'public', 'assets');
const OUT_DIR = join(IN_DIR, 'out');
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.bmp']);

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const files = (await readdir(IN_DIR)).filter(f => IMAGE_EXT.has(extname(f).toLowerCase()));

  if (files.length === 0) {
    console.log('public/assets/ 下没有图片文件');
    return;
  }

  console.log(`找到 ${files.length} 张图片:\n${files.map(f => '  ' + f).join('\n')}\n`);

  for (const file of files) {
    const inPath = join(IN_DIR, file);
    const name = basename(file, extname(file));
    const outPath = join(OUT_DIR, `${name}.png`);

    console.log(`处理: ${file} ...`);
    const blob = await removeBackground(inPath, {
      model: 'medium',
      output: { format: 'image/png' },
    });
    const buffer = Buffer.from(await blob.arrayBuffer());
    await writeFile(outPath, buffer);
    console.log(`  -> out/${name}.png (${(buffer.length / 1024).toFixed(1)} KB)`);
  }

  console.log(`\n完成，输出到 public/assets/out/`);
}

main().catch(err => { console.error('抠图失败:', err.message); process.exit(1); });
