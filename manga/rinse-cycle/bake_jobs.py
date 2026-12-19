# In-world text for manga/rinse-cycle. Run: python3 manga/tools/bake.py manga/rinse-cycle [key ...]
# Each key is art/<key>.png -> art/baked/<key>.png. Quads are image px corners TL, TR, BR, BL of the
# surface (find them with manga/tools/quads.py and verify with manga/tools/grid.py). Options: see bake.py apply().
SIGN_MASK = (115, 185)
JOBS = {
 'p1-1': [  # half-dead neon over the storefront: all letters as unlit tubes, then light all but the T
   dict(quad=[[897, 442], [1270, 391], [1270, 450], [897, 469]], lines=['L U C K Y   L I N T'], font='neon', weight=800,
        mode='dead', tube=135, sizes=[0.78], align='left', margin=0.04, soft=0.5),
   dict(quad=[[897, 442], [1270, 391], [1270, 450], [897, 469]], lines=['L U C K Y   L I N'], font='neon', weight=800,
        mode='neon', glow=4, sizes=[0.78], align='left', margin=0.04, soft=0.5),
 ],
 'p1-5': [
   dict(quad=[[470, 56], [543, 107], [530, 248], [456, 209]], lines=['NO', 'SITTING', 'IN', 'DRYERS'], font='marker', spacing=0.03,
        margin=0.07, jitter=2, seed=1, mask=SIGN_MASK, wear=0.25, soft=0.7),
   dict(quad=[[580, 139], [643, 185], [636, 305], [574, 272]], lines=['CHANGE', 'MACHINE', 'IS', 'MOODY'], font='marker', spacing=0.03,
        margin=0.07, jitter=2, seed=2, mask=SIGN_MASK, wear=0.25, soft=0.7),
 ],
 'p2-1': [
   dict(quad=[[462, 216], [690, 203], [700, 345], [462, 393]], lines=['IF IT SHAKES,', 'HIT THE TOP.'], font='marker',
        margin=0.1, jitter=1.5, seed=3, mask=SIGN_MASK, wear=0.2, soft=0.7),
 ],
 'p2-2': [  # stamped labels on worn metal plates; the third is rubbed almost blank
   dict(quad=[[12, 660], [372, 660], [372, 836], [12, 836]], lines=['PERM PRESS'], font='stencil', weight=600,
        margin=0.17, fill=0.45, ink=20, opacity=0.88, wear=0.35, wearScale=3, seed=4),
   dict(quad=[[470, 670], [810, 670], [810, 848], [470, 848]], lines=['DELICATE'], font='stencil', weight=600,
        margin=0.17, fill=0.45, ink=20, opacity=0.88, wear=0.35, wearScale=3, seed=5),
   dict(quad=[[878, 682], [1185, 682], [1185, 852], [878, 852]], lines=['NORMAL'], font='stencil', weight=600,
        margin=0.17, fill=0.45, ink=40, opacity=0.4, wear=0.85, wearScale=3, seed=6),
 ],
 'p5-1': [  # backlit vending display, dot-matrix
   dict(quad=[[188, 50], [388, 156], [388, 490], [186, 462]], lines=['SOLD', 'OUT'], font='lcd', mode='backlit',
        margin=0.1, fill=0.72, dots=5, ink=35, bleed=2.0, mask=(150, 215)),
 ],
 'p5-2': [  # masking tape on the curved jug, in Noa's handwriting
   dict(quad=[[648, 586], [789, 560], [788, 605], [648, 634]], lines=["NOA'S.", 'DO NOT STEAL.'], font='hand',
        margin=0.08, curve=0.45, jitter=1, seed=7, mask=(105, 170), ink=30, soft=0.5, spacing=0.02),
 ],
 'p5-5-sign': [  # notice corner, cut off by the frame
   dict(quad=[[-233, 6], [205, -100], [238, 106], [-200, 212]], lines=['CLEAN UP YOUR', 'OWN SPILLS.', 'I MEAN IT.'],
        font='marker', align='right', margin=0.07, jitter=1.5, seed=8, mask=(150, 210), wear=0.2, soft=0.7),
 ],
 'p8-3': [
   dict(quad=[[482, 44], [761, 37], [763, 196], [482, 198]], lines=['NO SITTING', 'IN DRYERS'], font='marker',
        margin=0.1, jitter=1.5, seed=9, mask=SIGN_MASK, wear=0.2, soft=0.7),
 ],
 'p8-5': [  # phone: today's hint + where she is in the 3-puzzle day
   dict(quad=[[359, 1042], [814, 985], [820, 1048], [367, 1105]], lines=["TODAY'S HINT:", 'Something you should always', 'clean up yourself.'],
        font='ui', weight=700, margin=0.07, ink=15, soft=0.45, mask=(150, 210), spacing=0.08),
   dict(quad=[[380, 1124], [800, 1072], [803, 1108], [384, 1160]], lines=['PUZZLE 1 of 3  ·  PURR METER 0'],
        font='ui', weight=800, margin=0.08, ink=60, soft=0.45, mask=(170, 220)),
 ],
}

def shake_sign(q, seed): return [dict(quad=q, lines=['IF IT SHAKES,', 'HIT THE TOP.'], font='marker', margin=0.1, jitter=1.5,
                                      seed=seed, mask=SIGN_MASK, wear=0.2, soft=0.7)]
JOBS.update({
 'p3-2': shake_sign([[592, 132], [720, 160], [704, 238], [556, 202]], 11),
 'p3-3': shake_sign([[400, 632], [604, 624], [608, 718], [392, 736]], 12),
 'p3-6': shake_sign([[336, 492], [444, 484], [448, 546], [332, 553]], 13),
 'p4-2': shake_sign([[292, 348], [416, 345], [418, 417], [294, 418]], 14),
 'p7-3': [
   dict(quad=[[70, 246], [138, 246], [138, 348], [70, 348]], lines=['NO', 'SITTING', 'IN', 'DRYERS'], font='marker',
        spacing=0.03, margin=0.08, jitter=2, seed=15, mask=(110, 165), wear=0.2, soft=0.7),
   dict(quad=[[195, 245], [270, 245], [270, 348], [195, 348]], lines=['CHANGE', 'MACHINE', 'IS', 'MOODY'], font='marker',
        spacing=0.03, margin=0.08, jitter=2, seed=16, mask=(110, 165), wear=0.2, soft=0.7),
 ],
 'p5-3': [
   dict(quad=[[676, 522], [902, 432], [950, 550], [720, 630]], lines=["NOA'S.", 'DO NOT STEAL.'], font='hand',
        margin=0.1, curve=0.3, jitter=1, seed=17, mask=(150, 215), ink=30, soft=0.6, spacing=0.02),
 ],
 'p8-4': [
   dict(quad=[[852, 343], [1268, 226], [1268, 286], [852, 371]], lines=['L U C K Y   L I N T'], font='neon', weight=800,
        mode='dead', tube=135, sizes=[0.78], align='left', margin=0.04, soft=0.5),
   dict(quad=[[852, 343], [1268, 226], [1268, 286], [852, 371]], lines=['L U C K Y   L I N'], font='neon', weight=800,
        mode='neon', glow=4, sizes=[0.78], align='left', margin=0.04, soft=0.5),
 ],
})
