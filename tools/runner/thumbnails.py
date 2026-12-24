"""Export lightweight transparent picker images from the full-resolution catalog cards."""

from pathlib import Path

from PIL import Image

for card in (Path(__file__).resolve().parents[2] / 'public/characters/cards').glob('*.png'):
    with Image.open(card) as source:
        source.thumbnail((360, 432), Image.Resampling.LANCZOS)
        source.save(card.with_suffix('.webp'), quality=91, method=5)
