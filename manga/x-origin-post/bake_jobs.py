# In-world text for the X origin post. Run: python3 manga/tools/bake.py manga/x-origin-post [key ...]
JOBS = {
 'x2-boss': [  # the assignment printout: unreadable lines in the paper's perspective, inside its margins
   dict(quad=[[75, 650], [448, 740], [630, 1150], [150, 1065]], greek=18, gaps=[3, 10], margin=0.13, seed=31, thick=0.2,
        ink=40, opacity=0.8, soft=0.45, mask=(185, 230)),
 ],
 'x3-badge': [  # his staff ID, left on the desk (card's inner face, read along its long axis)
   dict(quad=[[440, 535], [680, 610], [510, 850], [270, 745]], lines=['MEWTEX', 'Data Analyst II'],
        font='ui', weight=800, margin=0.12, ink=25, soft=0.5, mask=(180, 235), ys=[0.42, 0.6], sizes=[0.16, 0.085]),
 ],
 'x4-board': [  # the meter sketch's label, inside its paper, large enough for the feed
   dict(quad=[[413, 423], [523, 425], [523, 455], [413, 453]], lines=['PURR METER?'], font='marker', margin=0.03,
        jitter=1.5, seed=24, mask=(150, 225), ink=30),
 ],
}
