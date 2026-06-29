"""抠图脚本 — 去除图片背景，输出透明 PNG
用法: python remove_bg.py           # 处理 public/assets/ 下所有图片
      python remove_bg.py 图片.png   # 处理单张
"""

import sys, os
from pathlib import Path
from rembg import remove, new_session

IN_DIR = Path(__file__).parent / 'public' / 'assets'
OUT_DIR = IN_DIR / 'out'
IMAGE_EXT = {'.png', '.jpg', '.jpeg', '.webp', '.bmp'}


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 收集输入文件
    if len(sys.argv) > 1:
        files = [Path(p) for p in sys.argv[1:] if Path(p).is_file()]
    else:
        files = sorted(
            f for f in IN_DIR.iterdir()
            if f.suffix.lower() in IMAGE_EXT and f.is_file()
        )

    if not files:
        print('没有找到图片文件')
        return

    print(f'找到 {len(files)} 张图片:')
    for f in files:
        print(f'  {f.name}')
    print()

    # 加载模型（首次会下载 ~170MB）
    print('加载模型...')
    session = new_session('u2net')

    for f in files:
        out_path = OUT_DIR / f'{f.stem}.png'
        print(f'处理: {f.name} ...', end=' ', flush=True)

        data = f.read_bytes()
        result = remove(data, session=session)

        out_path.write_bytes(result)
        size_kb = len(result) / 1024
        print(f'-> out/{out_path.name} ({size_kb:.0f} KB)')

    print(f'\n完成，输出到 {OUT_DIR}/')


if __name__ == '__main__':
    main()
