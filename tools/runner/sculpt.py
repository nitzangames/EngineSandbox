import hair
import jacket
import legs
import pattern
import portrait
from mesh import export
from style import mascot, name

if mascot:
    from mascots import sculpt

    sculpt(name)
    armholes = None
else:
    portrait.head()
    hair.style()
    armholes = jacket.top()
legs.trousers()
for side in (-1, 1):
    jacket.sleeve(side, armholes)
    legs.hand(side)
    legs.sneaker(side)
pattern.bake()
export()
