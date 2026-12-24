"""Fixed novelty costumes. Each recipe builds the torso and head in one skin."""


def sculpt(name):
    if name in ('banana', 'hotdog', 'sundae', 'prickles', 'kernel'):
        import fairground as collection
    elif name in ('rewind', 'ribbit', 'pizza', 'orbit', 'mochi'):
        import arcade as collection
    elif name in ('snaps', 'fizz', 'duster', 'yolk', 'bubbles'):
        import creatures as collection
    else:
        import carnival as collection
    getattr(collection, name)()
