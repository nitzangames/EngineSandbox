"""Permanent costume colours and silhouette controls for the mascot bakes."""

from typing import NamedTuple


class Costume(NamedTuple):
    # Main, contrast, shadow, trim, glove, glove light, trousers, trouser light
    palette: str
    iris: str
    # Seat, shoulder, arm, thigh and calf proportions
    frame: tuple
    sleeves: str
    legs: str


costumes = {
    'banana': Costume(
        'ffcb16 fff09a e79008 00bcaa 991737 f53542 175469 097584',
        '378571',
        (0.98, 1.08, 1.09, 0.89, 0.82),
        'boxer',
        'lace',
    ),
    'hotdog': Costume(
        'd13723 f5a532 9e2022 ffd531 faf2ce ffffff 6c202c b02d27',
        '653124',
        (1.02, 0.95, 0.76, 0.79, 0.77),
        'diner',
        'socks',
    ),
    'sundae': Costume(
        '6cdec2 f788bd 703141 ff4674 ffe3d4 ffffff 57315a 985181',
        '962755',
        (1.07, 0.91, 0.79, 0.93, 0.74),
        'scoop',
        'socks',
    ),
    'prickles': Costume(
        '26ab73 84d344 146247 ffc838 226552 3aaa56 245146 398865',
        '983b24',
        (1.11, 1.01, 1.01, 1.02, 0.82),
        'cactus',
        'boots',
    ),
    'kernel': Costume(
        'e03437 fff1cd 90223e ffb625 fff3c7 ffffff 202340 38385e',
        '35688b',
        (1.01, 1.09, 0.85, 0.87, 0.88),
        'parade',
        'lace',
    ),
    'rewind': Costume(
        '139da4 8bf4ec 125166 f85e40 17223d 343358 18223e 32395a',
        '12f2f1',
        (0.95, 1.06, 0.94, 0.84, 0.93),
        'metal',
        'mech',
    ),
    'ribbit': Costume(
        'ffc821 6ed44d dd6524 3aafa1 409f49 9bde43 337b48 82c743',
        'dc9026',
        (1.13, 0.96, 0.93, 1.08, 1.02),
        'puff',
        'boots',
    ),
    'pizza': Costume(
        'ffb22f ee3632 c9601e 40b76c dc3225 f4512b 8d2536 cc3035',
        '932f27',
        (0.91, 1.03, 0.71, 0.73, 0.76),
        'diner',
        'socks',
    ),
    'orbit': Costume(
        'e8edff 9246ed 363775 26ddef 28284d 7048bd 43377a 765bc8',
        'af9cff',
        (1.04, 1.07, 0.97, 1.03, 0.91),
        'puff',
        'mech',
    ),
    'mochi': Costume(
        'fff5e2 12303a 1c142d f95450 141526 292139 181628 282038',
        'c28332',
        (1.17, 1.0, 0.84, 1.02, 0.84),
        'chef',
        'wrap',
    ),
    'snaps': Costume(
        '72c436 302d4c 266450 ea3d73 347c38 86cb46 24223b 4e4368',
        'e48124',
        (1.01, 1.13, 1.15, 1.11, 1.03),
        'punk',
        'lace',
    ),
    'fizz': Costume(
        'e22751 fff7ce a71949 32dcda 0f394d 1c5970 252749 593079',
        '2973aa',
        (0.97, 0.92, 0.73, 0.85, 0.78),
        'parade',
        'mech',
    ),
    'duster': Costume(
        '623497 50e4da 331e57 ffe26d 312052 563372 261848 653972',
        '50f5ef',
        (1.06, 0.93, 0.65, 0.82, 0.71),
        'scoop',
        'wrap',
    ),
    'yolk': Costume(
        'eee9d7 7a9cbc 34537c ff871b 354061 597298 26365e 405480',
        '924324',
        (1.09, 1.11, 1.02, 1.06, 1.04),
        'metal',
        'mech',
    ),
    'bubbles': Costume(
        'ff8121 ffc344 c4462a 30decc 152944 205578 142540 20758d',
        '198ea5',
        (1.12, 0.99, 0.91, 1.08, 0.87),
        'diver',
        'mech',
    ),
    'radar': Costume(
        '50326e e03564 221731 faae4e 181129 423562 251630 4e2c5b',
        'e92f57',
        (0.93, 1.04, 0.72, 0.81, 0.72),
        'parade',
        'boots',
    ),
    'splash': Costume(
        'ffce15 ff382c f08b1c 45e0ed e97716 ffb72d 007993 0bbaba',
        '1a80a1',
        (1.19, 1.02, 0.89, 0.95, 0.89),
        'diver',
        'socks',
    ),
    'shiitake': Costume(
        'da3830 ffe0a1 87303c eba02e a35a32 f8c170 335746 648042',
        '824026',
        (1.03, 0.89, 0.77, 0.92, 0.8),
        'puff',
        'boots',
    ),
    'bolt': Costume(
        '6260c3 a1ccf5 302a69 ffe429 303062 776ef1 212349 46268c',
        'fdbe13',
        (0.99, 1.12, 1.13, 0.94, 0.94),
        'boxer',
        'wrap',
    ),
    'bonbon': Costume(
        'eb327e 2ddac4 8829ae ffd737 382466 812cba 692295 c837ab',
        '3684a3',
        (1.08, 0.97, 0.94, 0.97, 0.86),
        'fringe',
        'fiesta',
    ),
}
