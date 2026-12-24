"""One immutable design per bake. Color swatches are sRGB."""

from typing import NamedTuple

from collection import looks
from mascot_styles import costumes
from mesh import ref


class Portrait(NamedTuple):
    skin: str
    highlight: str
    shadow: str
    cheek: str
    lip: str
    lower_lip: str
    iris: str
    hair: str
    glint: str
    brow: str


class Kit(NamedTuple):
    shell: str
    shoulder: str
    seam: str
    accent: str
    ink: str
    web: str
    pants: str
    fold: str


portraits = {
    'breakwater': Portrait(
        'c47a52', 'dc9264', '8f4735', 'bc6047', '9a4439', 'c96855', '854222', '211720', '5c3b38', '2d1a22'
    ),
    'mira': Portrait(
        '925139', 'be7854', '592b27', 'ad4639', '792434', 'bc5353', 'aa6528', '191421', '51343a', '26151e'
    ),
    'soren': Portrait(
        'cf906c', 'efb788', '955d49', 'c5745a', '9a5646', 'c7725e', '508982', '332c30', '988073', '493532'
    ),
    'hana': Portrait(
        'f4b587', 'ffdab1', 'bd7057', 'ec785f', 'b83e48', 'ec7868', '418073', '67222a', 'ff8043', '762e27'
    ),
    'jules': Portrait(
        '79432e', 'ab6341', '54261f', '913726', '763931', 'a65348', '723b1c', '26191c', 'cf8744', '27141a'
    ),
}
kits = {
    'breakwater': Kit('ef4825', 'ff6931', 'b32c1a', 'ffb22c', '202638', '343b50', '2a3142', '383e51'),
    'mira': Kit('078783', 'e5f5df', '004953', 'ffb536', '0f293c', '265469', '1c314b', '2b465e'),
    'soren': Kit('34557a', '6c90aa', '15283f', 'f7bb58', '182636', '354861', '213451', '446286'),
    'hana': Kit('a781dd', 'f7d5f3', '573585', 'fa688a', '2d1e48', '694380', '281f40', '503965'),
    'jules': Kit('ffb219', '272635', 'ad5715', 'f44632', '21202a', '393948', '16192b', '343448'),
}
name = ref['runner']['id']
female = ref['runner'].get('gender') == 'Female'
original = name == 'breakwater'
complexions = {
    'pearl': 'f4c097 ffdeb7 bc765d f68478 a92450 ef7186',
    'rose': 'e9a87d ffd39f ac5547 e66b54 9c4337 e67a5e',
    'almond': 'daa079 fcd4a2 995246 dd6859 932e37 d96a60',
    'olive': 'c68660 f3bc89 884036 b95b4f 8b3134 d36455',
    'bronze': 'b36241 e99160 733128 cc523c 8b2c2d c45845',
    'copper': '985134 d5794f 682923 b74039 862337 c95054',
    'umber': '723a2a aa6243 481f21 9a3229 66212b b05346',
    'ebony': '552e28 945340 371521 9b3836 741834 c74254',
}
look = looks.get(name)
mascot = costumes.get(name)
if mascot:
    kit = Kit(*mascot.palette.split())
    face = portraits['breakwater']._replace(iris=mascot.iris)
elif look:
    base, tip, brow, iris = look.pigment.split()
    face = Portrait(*complexions[look.complexion].split(), iris, base, tip, brow)
    kit = Kit(*look.palette.split())
else:
    face = portraits[name]
    kit = kits[name]
