"""Renders the photos of the garage. Usage: catalog_photos.py OUTPUT_FOLDER car (tiziu, rx-01 or xt-01)"""

import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import export_rx01  # noqa: E402  also adds the views of the RX-01
import export_xt01  # noqa: E402  also adds the views of the XT-01
import preview  # noqa: E402

if __name__ == '__main__':
    folder, car = sys.argv[1:3]
    if car == 'rx-01':
        export_rx01.assemble(export_rx01.scene())
    elif car == 'xt-01':
        export_xt01.assemble(export_xt01.scene())
    else:
        preview.assemble(False)
    preview.studio()
    settings = bpy.context.scene.render.image_settings
    settings.file_format, settings.quality = 'WEBP', 86
    view = 'xt_garage' if car == 'xt-01' else 'garage'
    preview.render(view, folder, (960, 540), 64)
    next(Path(folder).glob(f'{view}*')).rename(Path(folder) / f'{car}.webp')
